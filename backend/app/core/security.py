"""Password hashing and bearer-token authentication helpers."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4
from typing import Callable

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.models.models import TokenRevocation, User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login")


def _secret_key() -> str:
    if not settings.SECRET_KEY:
        raise RuntimeError("SECRET_KEY must be configured before starting the API.")
    return settings.SECRET_KEY


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed_password.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "jti": str(uuid4()),
        "sub": str(user.id),
        "role": user.role,
        "ver": user.credential_version,
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, _secret_key(), algorithm=settings.ALGORITHM)


def revoke_token(token: str, db: Session) -> None:
    payload = jwt.decode(token, _secret_key(), algorithms=[settings.ALGORITHM], options={"verify_exp": False})
    jti = payload.get("jti")
    user_id = int(payload.get("sub", ""))
    expires_at = datetime.fromtimestamp(float(payload["exp"]), tz=timezone.utc).replace(tzinfo=None)
    if not jti or db.query(TokenRevocation).filter(TokenRevocation.jti == jti).first():
        return
    db.add(TokenRevocation(jti=jti, user_id=user_id, expires_at=expires_at))
    db.commit()


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, _secret_key(), algorithms=[settings.ALGORITHM])
        user_id = int(payload.get("sub", ""))
        credential_version = int(payload.get("ver", 0))
        jti = payload.get("jti")
        if not jti or db.query(TokenRevocation).filter(TokenRevocation.jti == jti).first():
            raise unauthorized
    except (jwt.InvalidTokenError, TypeError, ValueError, RuntimeError):
        raise unauthorized

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user or user.credential_version != credential_version:
        raise unauthorized
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role.lower() != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access is required for this resource.",
        )
    return current_user


def user_or_admin_scope(current_user: User) -> Callable:
    """Return a scope predicate suitable for report ownership decisions."""
    return lambda report: current_user.role.lower() == "admin" or report.user_id == current_user.id
