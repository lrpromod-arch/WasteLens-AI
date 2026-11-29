"""V1 API Router — aggregates all endpoint modules under /api prefix."""

from fastapi import APIRouter

from backend.app.api.v1.endpoints import reports, materials

api_router = APIRouter()

api_router.include_router(reports.router, prefix="/reports", tags=["Waste Reports"])
api_router.include_router(materials.router, prefix="/materials", tags=["Material Reference"])
