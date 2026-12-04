"""Delete only expired JWT revocation records.

Run this independently on a schedule. It is never called by API requests.
"""

from __future__ import annotations

from datetime import datetime, timezone

from backend.app.core.database import SessionLocal
from backend.app.models.models import TokenRevocation


def cleanup_expired_revocations() -> int:
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None)
    with SessionLocal() as db:
        deleted = (
            db.query(TokenRevocation).filter(TokenRevocation.expires_at < cutoff).delete(synchronize_session=False)
        )
        db.commit()
        return deleted


if __name__ == "__main__":
    print(f"Removed {cleanup_expired_revocations()} expired token revocations.")
