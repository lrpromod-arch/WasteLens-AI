"""Explicitly provision one administrator from environment variables.

This script is intentionally separate from synthetic data seeding. It never
creates reports, detections, assessments, or recommendations.
Required environment variables: ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.app.core.database import SessionLocal
from backend.app.core.security import hash_password
from backend.app.models.models import User


def main() -> int:
    username = os.environ.get("ADMIN_USERNAME", "").strip()
    email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    password = os.environ.get("ADMIN_PASSWORD", "")
    if not username or not email or len(password) < 12:
        print("ADMIN_USERNAME, ADMIN_EMAIL, and ADMIN_PASSWORD (minimum 12 characters) are required.", file=sys.stderr)
        return 2

    with SessionLocal() as db:
        existing = db.query(User).filter((User.username == username) | (User.email == email)).first()
        if existing:
            if existing.role != "admin":
                existing.role = "admin"
                existing.hashed_password = hash_password(password)
                existing.is_active = True
                db.commit()
                print(f"Promoted existing account '{existing.username}' to administrator.")
            else:
                print(f"Administrator account '{existing.username}' already exists; no changes made.")
            return 0

        db.add(
            User(
                username=username,
                email=email,
                hashed_password=hash_password(password),
                role="admin",
                is_active=True,
            )
        )
        db.commit()
    print(f"Provisioned administrator '{username}'.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
