"""
Module M5 Predictive Waste Forecasting Endpoint.

GET /api/forecast — Returns future projected waste generation series
with regression error metrics (MAE/RMSE) and confidence intervals.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.security import require_admin
from backend.app.models.models import User
from backend.app.schemas.schemas import ForecastResponse
from backend.app.services import forecast_service

router = APIRouter()


@router.get(
    "",
    response_model=ForecastResponse,
    summary="Predict future waste generation volumes",
    description=(
        "Uses Scikit-Learn Ridge regression trained on historical daily collection "
        "rates and calendar seasonality to project waste volume trajectories "
        "for the upcoming period. Reports MAE, RMSE, and growth rate indicators."
    ),
)
def get_forecast(
    horizon_days: int = Query(
        default=7,
        ge=1,
        le=30,
        description="Forecast horizon in days (e.g., 7 days ahead)",
    ),
    persist: bool = Query(
        default=True,
        description="Whether to record forecast projections in MySQL forecasts table",
    ),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return forecast_service.generate_forecast(db, horizon_days=horizon_days, persist=persist)
