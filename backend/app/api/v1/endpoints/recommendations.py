"""
Module M6 Decision Support Recommendations Endpoint.

GET /api/recommendations — Retrieves contextual circular economy policy
recommendations and facility action plans.
"""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.security import require_admin
from backend.app.models.models import User
from backend.app.schemas.schemas import RecommendationResponse
from backend.app.services import decision_service

router = APIRouter()


@router.get(
    "",
    response_model=List[RecommendationResponse],
    summary="List circular economy recommendations",
    description=(
        "Retrieves active institutional recommendations and operational policy "
        "directives categorized by domain (INFRASTRUCTURE, LOGISTICS, QUALITY_CONTROL, CIRCULAR_PROCESS)."
    ),
)
def list_recommendations(
    category: Optional[str] = Query(
        default=None,
        description="Filter by recommendation category (e.g., INFRASTRUCTURE, LOGISTICS)",
    ),
    active_only: bool = Query(
        default=True,
        description="Only return active recommendation rules",
    ),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return decision_service.list_recommendations(db, category=category, active_only=active_only)
