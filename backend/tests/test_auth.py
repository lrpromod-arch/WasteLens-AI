"""Isolated authentication, ownership, and admin authorization tests."""

import hashlib
from fastapi.testclient import TestClient

from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

import jwt
import pytest

from backend.app.core.config import settings
from backend.app.core.security import create_access_token, hash_password
from backend.app.models.models import PasswordResetToken, User, WasteReport


def register(client: TestClient, username: str, email: str):
    return client.post(
        "/api/auth/register",
        json={
            "username": username,
            "email": email,
            "password": "Strong isolated password!123",
            "full_name": "Isolated Test User",
        },
    )


def login(client: TestClient, identity: str):
    return client.post(
        "/api/auth/login",
        json={"username_or_email": identity, "password": "Strong isolated password!123"},
    )


def test_registration_login_and_me(public_client, db_session):
    registered = register(public_client, "citizen-one", "citizen-one@example.test")
    assert registered.status_code == 201
    assert registered.json()["role"] == "citizen"

    logged_in = login(public_client, "citizen-one")
    assert logged_in.status_code == 200
    token = logged_in.json()["access_token"]
    assert token

    me = public_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "citizen-one@example.test"


def test_development_registration_limit_allows_more_than_five_attempts(public_client):
    if settings.ENVIRONMENT.lower() != "development":
        pytest.skip("Development-specific registration rate limit.")

    responses = [register(public_client, "development-limit-user", "development-limit@example.test") for _ in range(6)]
    assert responses[0].status_code == 201
    assert all(response.status_code == 409 for response in responses[1:])


def test_invalid_login_is_rejected(public_client):
    register(public_client, "citizen-two", "citizen-two@example.test")
    response = public_client.post(
        "/api/auth/login",
        json={"username_or_email": "citizen-two", "password": "wrong-password"},
    )
    assert response.status_code == 401


def test_citizen_cannot_access_admin_endpoint(public_client):
    register(public_client, "citizen-three", "citizen-three@example.test")
    token = login(public_client, "citizen-three").json()["access_token"]
    response = public_client.get("/api/analytics/summary", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 403


def test_citizen_cannot_read_another_users_report(public_client, db_session):
    first = User(
        username="owner-one",
        email="owner-one@example.test",
        hashed_password=hash_password("Strong isolated password!123"),
        role="citizen",
        is_active=True,
    )
    second = User(
        username="owner-two",
        email="owner-two@example.test",
        hashed_password=hash_password("Strong isolated password!123"),
        role="citizen",
        is_active=True,
    )
    db_session.add_all([first, second])
    db_session.flush()
    report = WasteReport(
        user_id=first.id,
        image_path="isolated/report.jpg",
        quantity_kg=1.0,
        latitude=13.1,
        longitude=77.5,
        recorded_at=__import__("datetime").datetime.now(),
        status="PROCESSED",
    )
    db_session.add(report)
    db_session.commit()

    token = login(public_client, "owner-two").json()["access_token"]
    response = public_client.get(f"/api/reports/{report.id}", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 404


def test_valid_token_accesses_protected_endpoint(public_client):
    register(public_client, "valid-user", "valid-user@example.test")
    token = login(public_client, "valid-user").json()["access_token"]
    response = public_client.get("/api/reports", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200


def test_invalid_and_expired_tokens_are_rejected(public_client):
    invalid = public_client.get("/api/reports", headers={"Authorization": "Bearer invalid.token.value"})
    assert invalid.status_code == 401

    register(public_client, "expired-user", "expired-user@example.test")
    user = public_client.get("/api/auth/me", headers={}).status_code
    assert user == 401

    expired_token = jwt.encode(
        {
            "sub": "1",
            "role": "citizen",
            "jti": "expired-test-token",
            "iat": datetime.now(timezone.utc) - timedelta(hours=1),
            "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    response = public_client.get("/api/reports", headers={"Authorization": f"Bearer {expired_token}"})
    assert response.status_code == 401


def test_logout_revokes_only_the_current_token(public_client):
    register(public_client, "logout-one", "logout-one@example.test")
    token_one = login(public_client, "logout-one").json()["access_token"]
    register(public_client, "logout-two", "logout-two@example.test")
    token_two = login(public_client, "logout-two").json()["access_token"]

    logout = public_client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token_one}"})
    assert logout.status_code == 200
    assert public_client.get("/api/reports", headers={"Authorization": f"Bearer {token_one}"}).status_code == 401
    assert public_client.get("/api/reports", headers={"Authorization": f"Bearer {token_two}"}).status_code == 200


def test_login_creates_a_fresh_session_after_logout(public_client):
    register(public_client, "fresh-session", "fresh-session@example.test")
    first = login(public_client, "fresh-session").json()["access_token"]
    public_client.post("/api/auth/logout", headers={"Authorization": f"Bearer {first}"})
    second = login(public_client, "fresh-session").json()["access_token"]
    assert second != first
    assert public_client.get("/api/reports", headers={"Authorization": f"Bearer {second}"}).status_code == 200


def test_password_reset_updates_password_invalidates_sessions_and_consumes_token(
    public_client, db_session, monkeypatch
):
    register(public_client, "reset-user", "reset-user@example.test")
    previous_session = login(public_client, "reset-user").json()["access_token"]
    sent_emails = []
    monkeypatch.setattr(
        "backend.app.api.v1.endpoints.auth.password_reset_email_configured",
        lambda: True,
    )
    monkeypatch.setattr(
        "backend.app.api.v1.endpoints.auth.send_password_reset_email",
        lambda email, url: sent_emails.append((email, url)),
    )

    requested = public_client.post(
        "/api/auth/password-reset/request",
        json={"email": "reset-user@example.test"},
    )
    assert requested.status_code == 202
    assert requested.json()["message"] == ("If an account exists for that email, a password reset link will be sent.")
    assert len(sent_emails) == 1
    assert sent_emails[0][0] == "reset-user@example.test"
    raw_token = parse_qs(urlparse(sent_emails[0][1]).query)["token"][0]
    stored_token = db_session.query(PasswordResetToken).one()
    assert stored_token.token_hash == hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    updated = public_client.post(
        "/api/auth/password-reset/confirm",
        json={"token": raw_token, "password": "Replacement password!123"},
    )
    assert updated.status_code == 200
    assert login(public_client, "reset-user").status_code == 401
    assert (
        public_client.post(
            "/api/auth/login",
            json={
                "username_or_email": "reset-user",
                "password": "Replacement password!123",
            },
        ).status_code
        == 200
    )
    assert (
        public_client.get(
            "/api/reports",
            headers={"Authorization": f"Bearer {previous_session}"},
        ).status_code
        == 401
    )
    assert (
        public_client.post(
            "/api/auth/password-reset/confirm",
            json={"token": raw_token, "password": "Another replacement!123"},
        ).status_code
        == 400
    )


def test_password_reset_does_not_disclose_unknown_email(public_client, monkeypatch):
    monkeypatch.setattr(
        "backend.app.api.v1.endpoints.auth.password_reset_email_configured",
        lambda: True,
    )
    sent_emails = []
    monkeypatch.setattr(
        "backend.app.api.v1.endpoints.auth.send_password_reset_email",
        lambda email, url: sent_emails.append((email, url)),
    )

    response = public_client.post(
        "/api/auth/password-reset/request",
        json={"email": "missing@example.test"},
    )
    assert response.status_code == 202
    assert response.json()["message"] == ("If an account exists for that email, a password reset link will be sent.")
    assert sent_emails == []


def test_password_reset_rejects_expired_token(public_client, db_session):
    user = User(
        username="expired-reset",
        email="expired-reset@example.test",
        hashed_password=hash_password("Strong isolated password!123"),
        role="citizen",
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()
    db_session.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hashlib.sha256(b"expired-reset-token-value").hexdigest(),
            expires_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=1),
        )
    )
    db_session.commit()

    response = public_client.post(
        "/api/auth/password-reset/confirm",
        json={
            "token": "expired-reset-token-value",
            "password": "Replacement password!123",
        },
    )
    assert response.status_code == 400
