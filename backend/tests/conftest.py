"""
Pytest fixtures for WasteLense0.1 backend test suite.

Uses an in-memory SQLite database to avoid requiring MySQL during CI
and to guarantee test isolation. The `get_db` dependency is overridden
to point to the test database.
"""

from __future__ import annotations

import io
import os
import sys
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

# Ensure repo root is importable
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

# Override env before importing app modules
os.environ["DATABASE_URL_OVERRIDE"] = "sqlite://"
os.environ["DEBUG"] = "False"
os.environ["UPLOAD_DIR"] = str(Path(__file__).resolve().parent / "test_uploads")
os.environ["SECRET_KEY"] = "isolated-test-secret-key-for-sqlite-tests"

from backend.app.core.database import Base, get_db
from backend.app.core.security import get_current_user
from backend.app.core.rate_limit import _local_counts
from backend.app.models import (  # noqa: E402  — registers all models with Base
    MaterialReference,
)
from backend.app.models.models import User  # noqa: E402
from backend.app.main import app  # noqa: E402

# ---------------------------------------------------------------------------
# In-memory SQLite engine for tests
# ---------------------------------------------------------------------------

engine_test = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)


# SQLite does not enforce FK constraints by default — enable them
@event.listens_for(engine_test, "connect")
def _set_sqlite_pragma(dbapi_conn, connection_record):
    cursor = dbapi_conn.cursor()
    cursor.execute("PRAGMA foreign_keys=ON;")
    cursor.close()


TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine_test)


def override_get_db() -> Generator[Session, None, None]:
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture()
def test_admin_user(db_session: Session) -> User:
    """Create an isolated admin identity for existing protected endpoint tests."""
    user = User(
        username="isolated-admin",
        email="isolated-admin@example.test",
        hashed_password="unused-test-hash",
        role="admin",
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def override_current_user() -> User:
    return User(
        id=1,
        username="isolated-admin",
        email="isolated-admin@example.test",
        hashed_password="unused-test-hash",
        role="admin",
        is_active=True,
    )


app.dependency_overrides[get_current_user] = override_current_user


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def setup_test_db():
    """Create all tables before each test, drop them afterwards."""
    _local_counts.clear()
    Base.metadata.create_all(bind=engine_test)
    session = TestingSessionLocal()
    session.add(
        User(
            id=1,
            username="isolated-admin",
            email="isolated-admin@example.test",
            hashed_password="unused-test-hash",
            role="admin",
            is_active=True,
        )
    )
    session.commit()
    session.close()
    yield
    Base.metadata.drop_all(bind=engine_test)


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """Provide a clean database session for service-layer tests."""
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client() -> TestClient:
    """FastAPI test client with dependency overrides."""
    return TestClient(app)


@pytest.fixture()
def public_client() -> Generator[TestClient, None, None]:
    """Client without the legacy admin override for authentication tests."""
    app.dependency_overrides.pop(get_current_user, None)
    client = TestClient(app)
    yield client
    app.dependency_overrides[get_current_user] = override_current_user


@pytest.fixture()
def seed_materials(db_session: Session) -> None:
    """Seed material_reference with 3 sample materials for testing."""
    from decimal import Decimal
    from backend.app.models.enums import RecoverabilityLevel

    materials = [
        MaterialReference(
            material_code="PET_PLASTIC",
            material_name="PET Plastic",
            recyclability_level=RecoverabilityLevel.HIGH,
            base_recyclability=Decimal("90.00"),
            default_value_min_per_kg=Decimal("15.00"),
            default_value_max_per_kg=Decimal("25.00"),
            standard_pathway="Mechanical Recycling",
        ),
        MaterialReference(
            material_code="CARDBOARD",
            material_name="Cardboard",
            recyclability_level=RecoverabilityLevel.HIGH,
            base_recyclability=Decimal("85.00"),
            default_value_min_per_kg=Decimal("9.00"),
            default_value_max_per_kg=Decimal("16.00"),
            standard_pathway="Pulp Recycling",
        ),
        MaterialReference(
            material_code="GLASS",
            material_name="Glass",
            recyclability_level=RecoverabilityLevel.MEDIUM,
            base_recyclability=Decimal("70.00"),
            default_value_min_per_kg=Decimal("2.00"),
            default_value_max_per_kg=Decimal("5.00"),
            standard_pathway="Cullet Crushing & Remelt",
        ),
    ]
    db_session.add_all(materials)
    db_session.commit()


@pytest.fixture()
def sample_image() -> tuple[str, io.BytesIO, str]:
    """Create a minimal valid JPEG binary for upload testing."""
    # Minimal JPEG binary (SOI + APP0 + EOI markers)
    jpeg_header = (
        b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
        b"\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t"
        b"\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a"
        b"\x1f\x1e\x1d\x1a\x1c\x1c $.' \",#\x1c\x1c(7),01444\x1f'9=82<.342"
        b"\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00"
        b"\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00"
        b"\x00\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b"
        b"\xff\xc4\x00\xb5\x10\x00\x02\x01\x03\x03\x02\x04\x03\x05\x05\x04"
        b"\x04\x00\x00\x01}\x01\x02\x03\x00\x04\x11\x05\x12!1A\x06\x13Qa\x07"
        b"\x22q\x142\x81\x91\xa1\x08#B\xb1\xc1\x15R\xd1\xf0$3br\x82\t\n\x16"
        b"\x17\x18\x19\x1a%&'()*456789:CDEFGHIJSTUVWXYZcdefghijstuvwxyz"
        b"\x83\x84\x85\x86\x87\x88\x89\x8a\x92\x93\x94\x95\x96\x97\x98\x99"
        b"\x9a\xa2\xa3\xa4\xa5\xa6\xa7\xa8\xa9\xaa\xb2\xb3\xb4\xb5\xb6\xb7"
        b"\xb8\xb9\xba\xc2\xc3\xc4\xc5\xc6\xc7\xc8\xc9\xca\xd2\xd3\xd4\xd5"
        b"\xd6\xd7\xd8\xd9\xda\xe1\xe2\xe3\xe4\xe5\xe6\xe7\xe8\xe9\xea\xf1"
        b"\xf2\xf3\xf4\xf5\xf6\xf7\xf8\xf9\xfa"
        b"\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xfb\xd2\x8a(\x03"
        b"\xff\xd9"
    )
    buf = io.BytesIO(jpeg_header)
    return ("test_waste.jpg", buf, "image/jpeg")


@pytest.fixture()
def cleanup_test_uploads():
    """Remove test upload directory after tests."""
    yield
    upload_dir = Path(os.environ.get("UPLOAD_DIR", "backend/tests/test_uploads"))
    if upload_dir.exists():
        import shutil

        shutil.rmtree(upload_dir, ignore_errors=True)
