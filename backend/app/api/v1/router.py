"""V1 API Router — aggregates all endpoint modules under /api prefix."""

from fastapi import APIRouter

from backend.app.api.v1.endpoints import (
    auth,
    analytics,
    analyze,
    forecast,
    materials,
    recommendations,
    reports,
    whatif,
)

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])

# Module M2 + M3 Unified Vision & Assessment
api_router.include_router(analyze.router, prefix="/analyze", tags=["AI Waste Analysis (M2+M3)"])

# Module M1 Collection & Ingestion
api_router.include_router(reports.router, prefix="/reports", tags=["Waste Reports (M1)"])

# Module M3 Material Reference Matrix
api_router.include_router(materials.router, prefix="/materials", tags=["Material Reference Matrix"])

# Module M4 Spatial Clustering & Trends
api_router.include_router(analytics.router, prefix="/analytics", tags=["Spatial & Trend Analytics (M4)"])

# Module M5 Predictive Forecasting
api_router.include_router(forecast.router, prefix="/forecast", tags=["Predictive Waste Forecasting (M5)"])

# Module M6 Decision Support & Simulation
api_router.include_router(whatif.router, prefix="/whatif", tags=["What-If Decision Simulator (M6)"])
api_router.include_router(recommendations.router, prefix="/recommendations", tags=["Circular Recommendations (M6)"])
