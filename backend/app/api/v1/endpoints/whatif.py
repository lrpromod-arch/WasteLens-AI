"""
Module M6 What-If Scenario Simulation Endpoint.

POST /api/whatif — Parametric decision simulator evaluating the economic
and diversion outcomes of hypothetical segregation improvements.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.schemas.schemas import WhatIfRequest, WhatIfResponse
from backend.app.services import decision_service

router = APIRouter()


@router.post(
    "",
    response_model=WhatIfResponse,
    status_code=status.HTTP_200_OK,
    summary="Simulate What-If segregation policy scenarios",
    description=(
        "Simulates institutional recovery outcomes: evaluates the net uplift in "
        "diverted kilograms, indicative INR resource value gains, and landfill "
        "diversion percentage resulting from hypothetical segregation improvements."
    ),
)
def run_whatif_simulation(
    request: WhatIfRequest,
    db: Session = Depends(get_db),
):
    return decision_service.simulate_whatif(
        db,
        segregation_improvement_pct=request.segregation_improvement_pct,
        timeframe_days=request.timeframe_days,
    )
