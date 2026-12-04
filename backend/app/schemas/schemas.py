"""
Pydantic v2 request / response schemas for WasteLens 0.1.

All monetary reference values are in INR and are illustrative
reference benchmarks, not guaranteed market prices.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _validate_password_length(password: str) -> str:
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Password must not exceed 72 UTF-8 bytes.")
    return password


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=12, max_length=128)
    full_name: Optional[str] = Field(default=None, max_length=100)

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, password: str) -> str:
        return _validate_password_length(password)


class LoginRequest(BaseModel):
    username_or_email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=1, max_length=128)


class PasswordResetRequest(BaseModel):
    email: str = Field(min_length=5, max_length=120)


class PasswordResetConfirm(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=12, max_length=128)

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, password: str) -> str:
        return _validate_password_length(password)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    full_name: Optional[str] = None
    role: str
    is_active: bool


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ---------------------------------------------------------------------------
# Waste Report schemas
# ---------------------------------------------------------------------------


class WasteReportCreate(BaseModel):
    """Fields accepted when creating a report via form data (non-file fields)."""

    quantity_kg: float = Field(default=1.0, ge=0.1, le=500.0, description="Estimated weight in kilograms")
    latitude: float = Field(default=13.1672, ge=-90.0, le=90.0, description="Latitude of collection site")
    longitude: float = Field(default=77.5348, ge=-180.0, le=180.0, description="Longitude of collection site")
    recorded_at: Optional[datetime] = Field(default=None, description="Client-side capture timestamp (ISO 8601)")
    user_id: Optional[int] = Field(default=None, description="Reporter user ID")
    notes: Optional[str] = Field(default=None, max_length=500, description="Optional notes")


class DetectionResponse(BaseModel):
    """YOLO detection result for a single waste report."""

    model_config = ConfigDict(from_attributes=True)

    material_type: str
    confidence: Decimal
    condition_grade: str
    contamination_level: str
    contamination_pct: Decimal
    bounding_boxes: Optional[Any] = None
    model_version: str


class RecoveryAssessmentResponse(BaseModel):
    """Circularity and economic recovery assessment."""

    model_config = ConfigDict(from_attributes=True)

    recoverability_level: str
    reference_value_min: Decimal
    reference_value_max: Decimal
    circularity_score: Decimal
    recommended_pathway: str
    calculation_breakdown: Optional[Any] = None


class WasteReportResponse(BaseModel):
    """Full waste report including detection and recovery assessment."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    report_uid: str
    user_id: Optional[int] = None
    image_path: str
    quantity_kg: Decimal
    latitude: Decimal
    longitude: Decimal
    recorded_at: datetime
    status: str
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    detection: Optional[DetectionResponse] = None
    recovery_assessment: Optional[RecoveryAssessmentResponse] = None


class WasteReportListResponse(BaseModel):
    """Paginated list of waste reports."""

    total: int
    page: int
    per_page: int
    reports: List[WasteReportResponse]


# ---------------------------------------------------------------------------
# Material Reference schemas
# ---------------------------------------------------------------------------


class MaterialReferenceResponse(BaseModel):
    """
    Material reference record with illustrative INR value range.
    NOTE: Values are reference benchmarks for decision support,
    not guaranteed market prices.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    material_code: str
    material_name: str
    recyclability_level: str
    base_recyclability: Decimal
    default_value_min_per_kg: Decimal
    default_value_max_per_kg: Decimal
    standard_pathway: str
    description: Optional[str] = None
    is_active: bool


# ---------------------------------------------------------------------------
# Generic response wrappers
# ---------------------------------------------------------------------------


class MessageResponse(BaseModel):
    """Simple message / status response."""

    message: str
    detail: Optional[str] = None


# ---------------------------------------------------------------------------
# Module M2+M3 Unified Analysis Response Schema
# ---------------------------------------------------------------------------


class AnalyzeRecoveryDetail(BaseModel):
    """Recovery assessment detail within AnalyzeResponse."""

    model_config = ConfigDict(from_attributes=True)

    recoverability_level: str
    circularity_score: Decimal
    reference_value_min_inr: Decimal
    reference_value_max_inr: Decimal
    quantity_kg: float
    recommended_pathway: str
    calculation_breakdown: Optional[Any] = None
    value_disclaimer: str = "Reference value for decision support; not an open market guarantee."


class AnalyzeResponse(BaseModel):
    """
    Unified end-to-end response for POST /api/analyze,
    connecting Module M1 (Collection), Module M2 (Vision Detection),
    and Module M3 (Recovery Assessment & Value Estimation).
    """

    model_config = ConfigDict(from_attributes=True)

    report_id: int
    report_uid: str
    image_url: str
    quantity_kg: Decimal
    latitude: Decimal
    longitude: Decimal
    recorded_at: datetime
    status: str

    detection: DetectionResponse
    recovery: AnalyzeRecoveryDetail


# ---------------------------------------------------------------------------
# Module M4 Spatial & Trend Analytics Schemas
# ---------------------------------------------------------------------------


class AnalyticsSummaryResponse(BaseModel):
    """Aggregate KPI statistics for Admin Dashboard cards."""

    total_reports: int
    total_quantity_kg: float
    recyclable_share_pct: float
    average_circularity_score: float
    active_hotspots_count: int
    top_material: str
    total_reference_value_min_inr: float
    total_reference_value_max_inr: float


class HotspotItem(BaseModel):
    """Geospatial hotspot cluster detected via DBSCAN."""

    id: Optional[int] = None
    cluster_identifier: str
    centroid_lat: float
    centroid_lng: float
    report_count: int
    total_quantity_kg: float
    primary_waste_type: str
    severity_score: float
    radius_meters: Optional[float] = None
    generated_at: Optional[datetime] = None


class HotspotsResponse(BaseModel):
    """List of detected geospatial waste clusters."""

    total_clusters: int
    noise_points_count: int
    hotspots: List[HotspotItem]


class MaterialDistributionItem(BaseModel):
    """Waste composition item."""

    material: str
    report_count: int
    total_quantity_kg: float
    share_pct: float


class TrendPoint(BaseModel):
    """Time-series daily/weekly data point."""

    date: str
    quantity_kg: float
    report_count: int
    avg_circularity: float


class TrendsResponse(BaseModel):
    """Historical timeline and category composition trends."""

    timeframe_days: int
    timeline: List[TrendPoint]
    composition: List[MaterialDistributionItem]


# ---------------------------------------------------------------------------
# Module M5 Predictive Forecasting Schemas
# ---------------------------------------------------------------------------


class ForecastPoint(BaseModel):
    """Future projected daily waste point with confidence bounds."""

    date: str
    predicted_kg: float
    lower_bound_kg: float
    upper_bound_kg: float


class ForecastResponse(BaseModel):
    """Predictive waste forecasting series and evaluation metrics."""

    target_metric: str
    horizon_days: int
    model_type: str
    mae_score: float
    rmse_score: float
    growth_rate_pct: float
    growth_indicator: str  # e.g., "+12.4% next period"
    historical: List[TrendPoint]
    forecast: List[ForecastPoint]


# ---------------------------------------------------------------------------
# Module M6 Decision Support & What-If Schemas
# ---------------------------------------------------------------------------


class WhatIfRequest(BaseModel):
    """What-if simulation parameters."""

    segregation_improvement_pct: float = Field(
        default=20.0, ge=0.0, le=100.0, description="Hypothetical segregation improvement %"
    )
    timeframe_days: int = Field(default=30, ge=7, le=180, description="Simulation horizon in days")


class WhatIfScenarioMetrics(BaseModel):
    """Scenario outcome metrics."""

    segregated_volume_kg: float
    recoverable_value_min_inr: float
    recoverable_value_max_inr: float
    landfill_diversion_pct: float
    avg_circularity_score: float


class WhatIfDelta(BaseModel):
    """Delta uplift between baseline and simulated scenario."""

    volume_gain_kg: float
    value_gain_min_inr: float
    value_gain_max_inr: float
    diversion_gain_pct: float
    circularity_gain: float


class WhatIfResponse(BaseModel):
    """Comparative results of What-If scenario simulation."""

    segregation_improvement_pct: float
    timeframe_days: int
    baseline: WhatIfScenarioMetrics
    simulated: WhatIfScenarioMetrics
    delta: WhatIfDelta
    policy_summary: str


class RecommendationResponse(BaseModel):
    """Decision support operational policy or recommendation."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    category: str
    description: str
    impact_level: str
    target_audience: str
    is_active: bool
    created_at: datetime
