"""Start an isolated SQLite-backed WasteLens server for browser tests."""

from __future__ import annotations

import argparse
import os
import sys
import tempfile
from pathlib import Path

import bcrypt

parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int, default=8010)
args = parser.parse_args()

test_root = Path(tempfile.mkdtemp(prefix="wastelens-playwright-"))
database_path = test_root / "browser.sqlite3"
upload_dir = test_root / "uploads"
upload_dir.mkdir()

os.environ["DATABASE_URL_OVERRIDE"] = f"sqlite:///{database_path.as_posix()}"
os.environ["UPLOAD_DIR"] = str(upload_dir)
os.environ["DEBUG"] = "False"
os.environ["PROJECT_NAME"] = "WasteLens 0.1"
os.environ["PORT"] = str(args.port)
os.environ["SECRET_KEY"] = "isolated-playwright-secret-key"
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from sqlalchemy import create_engine, event  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
import uvicorn  # noqa: E402

from backend.app.core.database import Base, get_db  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.app.models import MaterialReference, User  # noqa: E402
from backend.app.models.enums import RecoverabilityLevel  # noqa: E402

engine = create_engine(
    f"sqlite:///{database_path.as_posix()}",
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def enable_sqlite_foreign_keys(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def isolated_database():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = isolated_database

with SessionLocal() as db:
    db.add(
        User(
            id=1,
            username="playwright-admin",
            email="playwright-admin@example.test",
            hashed_password=bcrypt.hashpw(b"Playwright isolated password!123", bcrypt.gensalt()).decode("utf-8"),
            role="admin",
            is_active=True,
        )
    )
    db.add(
        MaterialReference(
            material_code="PET_PLASTIC",
            material_name="PET Plastic Bottles & Clear Containers",
            recyclability_level=RecoverabilityLevel.HIGH,
            base_recyclability=90,
            default_value_min_per_kg=15,
            default_value_max_per_kg=25,
            standard_pathway="Mechanical Plastic Flaking & Repelletization",
        )
    )
    db.commit()

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")
