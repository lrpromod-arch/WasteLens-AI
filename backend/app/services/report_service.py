"""
Report Service — business logic for waste report CRUD operations.

Handles image persistence, database record creation, pagination,
and cascading deletes with file cleanup.
"""

from __future__ import annotations

import logging
import os
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import UploadFile
import cv2
import numpy as np
from sqlalchemy.orm import Session, joinedload

from backend.app.core.config import settings
from backend.app.models.enums import ReportStatus
from backend.app.models.models import WasteReport, Detection

logger = logging.getLogger("wastelense.services.report")

ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
MAX_IMAGE_BYTES = settings.MAX_IMAGE_SIZE_MB * 1024 * 1024


async def save_upload_image(file: UploadFile) -> str:
    """
    Validate and persist an uploaded image file.

    Returns the relative path to the saved file.
    Raises ValueError on validation failure.
    """
    if not file or not file.filename:
        raise ValueError("No image file provided.")

    # Validate extension
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Unsupported image format '.{ext}'. " f"Allowed: {', '.join(ALLOWED_EXTENSIONS)}")

    # Validate content type
    if file.content_type and not file.content_type.startswith("image/"):
        raise ValueError(f"Invalid content type: {file.content_type}. Expected image/*.")

    # Read and validate size
    contents = await file.read()
    if len(contents) > MAX_IMAGE_BYTES:
        raise ValueError(
            f"Image size {len(contents) / (1024 * 1024):.1f} MB exceeds " f"the {settings.MAX_IMAGE_SIZE_MB} MB limit."
        )

    decoded = cv2.imdecode(np.frombuffer(contents, dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    if decoded is None:
        raise ValueError("Uploaded file is not a valid decodable image.")

    # Generate unique filename and save
    file_uid = str(uuid.uuid4())
    filename = f"{file_uid}.{ext}"
    uploads_dir = Path(settings.UPLOAD_DIR)
    uploads_dir.mkdir(parents=True, exist_ok=True)
    file_path = uploads_dir / filename

    with open(file_path, "wb") as f:
        f.write(contents)

    logger.info(f"Image saved: {file_path} ({len(contents)} bytes)")
    return str(file_path)


def remove_saved_upload(image_path: Optional[str]) -> None:
    """Remove only the newly saved upload after a failed workflow."""
    if image_path and os.path.isfile(image_path):
        try:
            os.remove(image_path)
            logger.info("Removed failed-workflow upload file")
        except OSError:
            logger.warning("Could not remove failed-workflow upload file")


def create_report(
    db: Session,
    *,
    image_path: str,
    quantity_kg: float = 1.0,
    latitude: float = 13.1672,
    longitude: float = 77.5348,
    recorded_at: Optional[datetime] = None,
    user_id: Optional[int] = None,
    notes: Optional[str] = None,
) -> WasteReport:
    """Create a new waste report record in the database."""
    report = WasteReport(
        report_uid=str(uuid.uuid4()),
        user_id=user_id,
        image_path=image_path,
        quantity_kg=quantity_kg,
        latitude=latitude,
        longitude=longitude,
        recorded_at=recorded_at or datetime.now(),
        status=ReportStatus.PENDING,
        notes=notes,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    logger.info(f"Report created: id={report.id} uid={report.report_uid}")
    return report


def get_report_by_id(db: Session, report_id: int) -> Optional[WasteReport]:
    """Fetch a single report with its detection and recovery assessment."""
    return (
        db.query(WasteReport)
        .options(
            joinedload(WasteReport.detection),
            joinedload(WasteReport.recovery_assessment),
        )
        .filter(WasteReport.id == report_id)
        .first()
    )


def get_report_by_uid(db: Session, report_uid: str) -> Optional[WasteReport]:
    """Fetch a single report by its UUID."""
    return (
        db.query(WasteReport)
        .options(
            joinedload(WasteReport.detection),
            joinedload(WasteReport.recovery_assessment),
        )
        .filter(WasteReport.report_uid == report_uid)
        .first()
    )


def list_reports(
    db: Session,
    *,
    page: int = 1,
    per_page: int = 20,
    status: Optional[str] = None,
    material_type: Optional[str] = None,
    owner_id: Optional[int] = None,
) -> dict:
    """
    List waste reports with pagination and optional filters.

    Returns a dict with total, page, per_page, and reports list.
    """
    query = db.query(WasteReport).options(
        joinedload(WasteReport.detection),
        joinedload(WasteReport.recovery_assessment),
    )

    # Apply filters
    if status:
        query = query.filter(WasteReport.status == status)
    if owner_id is not None:
        query = query.filter(WasteReport.user_id == owner_id)
    if material_type:
        query = query.join(WasteReport.detection).filter(Detection.material_type.ilike(f"%{material_type}%"))

    total = query.count()

    # Order by most recent first, with pagination
    reports = query.order_by(WasteReport.recorded_at.desc()).offset((page - 1) * per_page).limit(per_page).all()

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "reports": reports,
    }


def delete_report(db: Session, report_id: int) -> bool:
    """
    Delete a waste report and its associated image file.

    Returns True if deleted, False if report not found.
    """
    report = db.query(WasteReport).filter(WasteReport.id == report_id).first()
    if not report:
        return False

    # Delete associated image file from disk
    if report.image_path and os.path.isfile(report.image_path):
        try:
            os.remove(report.image_path)
            logger.info(f"Deleted image file: {report.image_path}")
        except OSError as e:
            logger.warning(f"Could not delete image file {report.image_path}: {e}")

    # Cascade delete handles detections and recovery_assessments
    db.delete(report)
    db.commit()
    logger.info(f"Report deleted: id={report_id}")
    return True


def get_report_count(db: Session) -> int:
    """Return total number of waste reports in the database."""
    return db.query(WasteReport).count()
