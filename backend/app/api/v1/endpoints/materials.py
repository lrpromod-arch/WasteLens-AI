"""
Material Reference Endpoints — read-only access to the configurable
waste material pricing and recyclability matrix.

NOTE: All INR (₹) values are illustrative reference benchmarks for
decision support, not guaranteed market prices.
"""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.security import require_admin
from backend.app.models.models import User
from backend.app.schemas.schemas import MaterialReferenceResponse
from backend.app.services import material_service

router = APIRouter()


@router.get(
    "",
    response_model=List[MaterialReferenceResponse],
    summary="List all material reference entries",
    description=(
        "Returns the configurable reference table mapping waste materials "
        "to baseline recyclability indices and illustrative per-kg INR value "
        "ranges. Values are reference benchmarks, not market guarantees."
    ),
)
def list_materials(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return material_service.list_materials(db)


@router.get(
    "/{material_code}",
    response_model=MaterialReferenceResponse,
    summary="Get a specific material reference",
    description="Retrieve a single material reference entry by its unique code.",
)
def get_material(
    material_code: str,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    material = material_service.get_material_by_code(db, material_code.upper())
    if not material:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Material with code '{material_code}' not found.",
        )
    return material
