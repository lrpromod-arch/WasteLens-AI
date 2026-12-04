"""Registration, login, current-user and logout endpoints."""

from datetime import datetime, timedelta, timezone
import hashlib
import logging
import secrets
import smtplib
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    revoke_token,
    verify_password,
)
from backend.app.core.config import settings
from backend.app.core.rate_limit import rate_limit
from backend.app.models.models import PasswordResetToken, User
from backend.app.services.email_service import password_reset_email_configured, send_password_reset_email
from backend.app.schemas.schemas import (
    AuthTokenResponse,
    LoginRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    RegisterRequest,
    UserResponse,
)

router = APIRouter()
token_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login")
logger = logging.getLogger(__name__)
PASSWORD_RESET_TOKEN_TTL = timedelta(minutes=30)
register_rate_limit = (
    settings.RATE_LIMIT_REGISTER_DEVELOPMENT
    if settings.ENVIRONMENT.lower() == "development"
    else settings.RATE_LIMIT_REGISTER
)


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    db: Session = Depends(get_db),
    _: None = Depends(rate_limit("register", register_rate_limit)),
):
    username = payload.username.strip()
    email = payload.email.strip().lower()
    if db.query(User).filter((User.username == username) | (User.email == email)).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username or email is already registered.")

    user = User(
        username=username,
        email=email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name.strip() if payload.full_name else None,
        role="citizen",
        is_active=True,
    )
    db.add(user)
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username or email is already registered.")
    return user


@router.post("/login", response_model=AuthTokenResponse)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
    _: None = Depends(rate_limit("login", settings.RATE_LIMIT_LOGIN)),
):
    identity = payload.username_or_email.strip()
    user = db.query(User).filter((User.username == identity) | (User.email == identity.lower())).first()
    if not user or not user.is_active or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username/email or password.")
    return AuthTokenResponse(access_token=create_access_token(user), user=user)


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/logout")
def logout(
    token: str = Depends(token_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    revoke_token(token, db)
    return {"message": "Logged out successfully. The current session has been revoked."}


@router.post("/password-reset/request", status_code=status.HTTP_202_ACCEPTED)
def request_password_reset(
    payload: PasswordResetRequest,
    db: Session = Depends(get_db),
    _: None = Depends(rate_limit("password_reset", settings.RATE_LIMIT_PASSWORD_RESET)),
):
    if not password_reset_email_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Password reset email delivery is not configured.",
        )

    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email, User.is_active.is_(True)).first()
    if user:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        db.query(PasswordResetToken).filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        ).update({"used_at": now}, synchronize_session=False)

        raw_token = secrets.token_urlsafe(32)
        token_record = PasswordResetToken(
            user_id=user.id,
            token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
            expires_at=now + PASSWORD_RESET_TOKEN_TTL,
        )
        db.add(token_record)
        db.commit()

        reset_url = f"{settings.PUBLIC_APP_URL.rstrip('/')}/reset-password" f"?token={quote(raw_token)}"
        try:
            send_password_reset_email(email, reset_url)
        except (OSError, smtplib.SMTPException):
            db.query(PasswordResetToken).filter(PasswordResetToken.id == token_record.id).update(
                {"used_at": datetime.now(timezone.utc).replace(tzinfo=None)}
            )
            db.commit()
            logger.exception("Could not deliver password reset email.")

    return {"message": "If an account exists for that email, a password reset link will be sent."}


@router.post("/password-reset/confirm")
def confirm_password_reset(
    payload: PasswordResetConfirm,
    db: Session = Depends(get_db),
    _: None = Depends(rate_limit("password_reset_confirm", settings.RATE_LIMIT_PASSWORD_RESET)),
):
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    token_record = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
        .first()
    )
    if not token_record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This password reset link is invalid or has expired.",
        )

    user = db.query(User).filter(User.id == token_record.user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This password reset link is invalid or has expired.",
        )

    user.hashed_password = hash_password(payload.password)
    user.credential_version += 1
    token_record.used_at = now
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None),
    ).update({"used_at": now}, synchronize_session=False)
    db.commit()
    return {"message": "Password updated. You can now sign in with your new password."}
