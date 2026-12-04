"""Isolated production-hardening tests."""

from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from backend.app.core import rate_limit
from backend.app.core.config import settings
from backend.app.core.security import hash_password
from backend.app.main import create_application
from backend.app.models.models import TokenRevocation, User
from backend.scripts.cleanup_token_revocations import cleanup_expired_revocations


def test_local_rate_limit_returns_429_after_configured_limit():
    rate_limit._local_counts.clear()
    assert rate_limit._local_check("test-client", 2, 60) is True
    assert rate_limit._local_check("test-client", 2, 60) is True
    assert rate_limit._local_check("test-client", 2, 60) is False


def test_production_api_docs_are_disabled(monkeypatch):
    monkeypatch.setattr(settings, "ENABLE_API_DOCS", False)
    app = create_application()
    client = TestClient(app)
    assert client.get("/docs").status_code == 404
    assert client.get("/redoc").status_code == 404
    assert client.get("/openapi.json").status_code == 404


def test_development_api_docs_are_enabled(monkeypatch):
    monkeypatch.setattr(settings, "ENABLE_API_DOCS", True)
    app = create_application()
    client = TestClient(app)
    assert client.get("/docs").status_code == 200
    assert client.get("/redoc").status_code == 200
    assert client.get("/openapi.json").status_code == 200


def test_revocation_cleanup_removes_only_expired_rows(db_session, monkeypatch):
    expired = TokenRevocation(
        jti="expired-cleanup-test",
        user_id=1,
        expires_at=datetime.utcnow() - timedelta(minutes=1),
    )
    active = TokenRevocation(
        jti="active-cleanup-test",
        user_id=1,
        expires_at=datetime.utcnow() + timedelta(minutes=30),
    )
    db_session.add_all([expired, active])
    db_session.commit()

    monkeypatch.setattr("backend.scripts.cleanup_token_revocations.SessionLocal", lambda: db_session)
    assert cleanup_expired_revocations() == 1
    assert db_session.query(TokenRevocation).filter_by(jti="expired-cleanup-test").first() is None
    assert db_session.query(TokenRevocation).filter_by(jti="active-cleanup-test").first() is not None
