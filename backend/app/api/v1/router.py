"""V1 API Router — aggregates all endpoint modules under /api prefix."""

from fastapi import APIRouter

from backend.app.api.v1.endpoints import analyze, materials, reports

api_router = APIRouter()

api_router.include_router(analyze.router, prefix="/analyze", tags=["AI Waste Analysis (M2+M3)"])
api_router.include_router(reports.router, prefix="/reports", tags=["Waste Reports (M1)"])
api_router.include_router(materials.router, prefix="/materials", tags=["Material Reference Matrix"])
