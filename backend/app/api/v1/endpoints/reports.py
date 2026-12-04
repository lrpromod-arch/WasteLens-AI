"""
Waste Reports Endpoints — M1 Data Collection + CRUD.

POST /api/reports       — Upload image + metadata, create a new waste report
GET  /api/reports       — List reports with pagination and filters
GET  /api/reports/{id}  — Get a specific report with detection & assessment
DELETE /api/reports/{id} — Delete a report and its image
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.config import settings
from backend.app.core.security import get_current_user
from backend.app.core.rate_limit import rate_limit
from backend.app.models.models import User
from backend.app.schemas.schemas import (
    MessageResponse,
    WasteReportListResponse,
    WasteReportResponse,
)
from backend.app.services import report_service

logger = logging.getLogger("wastelense.api.reports")

router = APIRouter()


@router.post(
    "",
    response_model=WasteReportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new waste report",
    description=(
        "Upload a waste image along with collection metadata "
        "(quantity, coordinates, timestamp). The image is validated "
        "for type and size, persisted to disk, and a database record "
        "is created with status PENDING."
    ),
)
async def create_report(
    file: UploadFile = File(..., description="Waste image (JPG, PNG, or WebP, max 10 MB)"),
    quantity_kg: float = Form(default=1.0, ge=0.1, le=500.0, description="Estimated weight in kg"),
    latitude: float = Form(default=13.1672, ge=-90.0, le=90.0, description="Collection latitude"),
    longitude: float = Form(default=77.5348, ge=-180.0, le=180.0, description="Collection longitude"),
    recorded_at: Optional[str] = Form(default=None, description="Capture timestamp (ISO 8601)"),
    user_id: Optional[int] = Form(default=None, description="Reporter user ID"),
    notes: Optional[str] = Form(default=None, description="Optional notes"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: None = Depends(rate_limit("report_create", settings.RATE_LIMIT_REPORT_CREATE)),
):
    # Save image to disk with validation
    try:
        image_path = await report_service.save_upload_image(file)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Parse optional timestamp
    parsed_time = None
    if recorded_at:
        try:
            parsed_time = datetime.fromisoformat(recorded_at)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid timestamp format: '{recorded_at}'. Use ISO 8601.",
            )

    # Create the database record
    try:
        report = report_service.create_report(
            db,
            image_path=image_path,
            quantity_kg=quantity_kg,
            latitude=latitude,
            longitude=longitude,
            recorded_at=parsed_time,
            user_id=current_user.id,
            notes=notes,
        )
    except Exception as exc:
        report_service.remove_saved_upload(image_path)
        logger.error("Report persistence failed: %s", type(exc).__name__)
        raise HTTPException(status_code=500, detail="Report could not be saved.") from exc

    return report


@router.get(
    "",
    response_model=WasteReportListResponse,
    summary="List waste reports",
    description="Retrieve a paginated list of waste reports with optional status and material type filters.",
)
def list_reports(
    page: int = Query(default=1, ge=1, description="Page number"),
    per_page: int = Query(default=20, ge=1, le=100, description="Items per page"),
    status_filter: Optional[str] = Query(
        default=None,
        alias="status",
        description="Filter by report status (PENDING, PROCESSED, REJECTED)",
    ),
    material_type: Optional[str] = Query(
        default=None,
        description="Filter by detected material type (partial match)",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = report_service.list_reports(
        db,
        page=page,
        per_page=per_page,
        status=status_filter,
        material_type=material_type,
        owner_id=None if current_user.role.lower() == "admin" else current_user.id,
    )
    return result


@router.get(
    "/{report_id}",
    response_model=WasteReportResponse,
    summary="Get a specific waste report",
    description="Retrieve a single waste report by ID, including detection and recovery assessment details.",
)
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = report_service.get_report_by_id(db, report_id)
    if not report or (current_user.role.lower() != "admin" and report.user_id != current_user.id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Waste report with id={report_id} not found.",
        )
    return report


@router.delete(
    "/{report_id}",
    response_model=MessageResponse,
    summary="Delete a waste report",
    description="Delete a waste report and its associated image file. Cascades to detection and assessment records.",
)
def delete_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = report_service.get_report_by_id(db, report_id)
    if not report or (current_user.role.lower() != "admin" and report.user_id != current_user.id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Waste report with id={report_id} not found.",
        )
    deleted = report_service.delete_report(db, report_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Waste report with id={report_id} not found.",
        )
    return MessageResponse(
        message="Report deleted successfully.",
        detail=f"Report id={report_id} and associated records have been removed.",
    )
