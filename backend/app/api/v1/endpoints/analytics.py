"""
Module M4 Spatial & Trend Analytics Endpoints.

GET /api/analytics/summary   — KPI summary metrics for dashboard cards
GET /api/analytics/hotspots  — Geospatial cluster centroids detected via DBSCAN
GET /api/analytics/trends    — Temporal volume timeline and composition distribution
"""

from __future__ import annotations


from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.security import require_admin
from backend.app.models.models import User
from backend.app.schemas.schemas import (
    AnalyticsSummaryResponse,
    HotspotsResponse,
    TrendsResponse,
)
from backend.app.services import analytics_service

router = APIRouter()


@router.get(
    "/summary",
    response_model=AnalyticsSummaryResponse,
    summary="Get analytics executive summary KPIs",
    description=(
        "Returns institutional aggregate indicators for admin dashboard KPI cards: "
        "Total waste logged, recyclable share %, active spatial hotspots, "
        "average circularity score, top waste category, and estimated recoverable value."
    ),
)
def get_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return analytics_service.get_summary(db)


@router.get(
    "/hotspots",
    response_model=HotspotsResponse,
    summary="Get spatial waste hotspots (DBSCAN)",
    description=(
        "Executes or retrieves geospatial clustering via Scikit-Learn DBSCAN "
        "over collection coordinates. Returns cluster centroids, report counts, "
        "severity ratings, and radius bounds for Leaflet GIS maps."
    ),
)
def get_hotspots(
    eps: float = Query(
        default=0.015,
        ge=0.001,
        le=1.0,
        description="DBSCAN maximum neighbor distance in degrees",
    ),
    min_samples: int = Query(
        default=3,
        ge=2,
        le=50,
        description="Minimum collection reports to constitute a spatial hotspot",
    ),
    persist: bool = Query(
        default=True,
        description="Whether to persist detected clusters to MySQL hotspots table",
    ),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return analytics_service.detect_hotspots(db, eps=eps, min_samples=min_samples, persist=persist)


@router.get(
    "/trends",
    response_model=TrendsResponse,
    summary="Get historical timeline and composition trends",
    description=(
        "Returns daily volume trajectories, report counts, and category percentage "
        "breakdowns across the 9 target waste classes over the selected timeframe."
    ),
)
def get_trends(
    days: int = Query(
        default=30,
        ge=7,
        le=365,
        description="Timeframe in days for historical trend aggregation",
    ),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return analytics_service.get_trends(db, days=days)
