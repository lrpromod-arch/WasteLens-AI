"""V1 endpoint sub-package."""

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

__all__ = [
    "auth",
    "analytics",
    "analyze",
    "forecast",
    "materials",
    "recommendations",
    "reports",
    "whatif",
]
