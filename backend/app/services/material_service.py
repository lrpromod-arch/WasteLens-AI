"""
Material Reference Service — read-only operations on the
configurable material_reference table.
"""

from __future__ import annotations

from typing import List, Optional

from sqlalchemy.orm import Session

from backend.app.models.models import MaterialReference


def list_materials(
    db: Session,
    *,
    active_only: bool = True,
) -> List[MaterialReference]:
    """Return all material reference entries, optionally filtered by active status."""
    query = db.query(MaterialReference)
    if active_only:
        query = query.filter(MaterialReference.is_active.is_(True))
    return query.order_by(MaterialReference.material_code).all()


def get_material_by_code(
    db: Session,
    material_code: str,
) -> Optional[MaterialReference]:
    """Fetch a single material reference by its unique code."""
    return (
        db.query(MaterialReference)
        .filter(MaterialReference.material_code == material_code)
        .first()
    )
