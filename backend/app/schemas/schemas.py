"""
Pydantic v2 request / response schemas for WasteLense0.1.

All monetary reference values are in INR and are illustrative
reference benchmarks, not guaranteed market prices.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field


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
    value_disclaimer: str = (
        "Reference value for decision support; not an open market guarantee."
    )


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

