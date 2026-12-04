"""
Unified AI Waste Analysis Endpoint (Modules M2 + M3).

POST /api/analyze
Uploads an image -> YOLOv8 detects material -> OpenCV heuristics evaluate
condition & contamination -> Recovery service calculates Circularity Score
and reference INR value range -> Persists to MySQL -> Returns complete result.
"""

from __future__ import annotations

import logging
from datetime import datetime
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.config import settings
from backend.app.core.security import get_current_user
from backend.app.core.rate_limit import rate_limit
from backend.app.models.enums import ReportStatus
from backend.app.models.models import Detection, RecoveryAssessment, WasteReport
from backend.app.models.models import User
from backend.app.schemas.schemas import (
    AnalyzeRecoveryDetail,
    AnalyzeResponse,
    DetectionResponse,
)
from backend.app.services import cv_heuristics, recovery_service, report_service, vision_service

logger = logging.getLogger("wastelense.api.analyze")

router = APIRouter()


@router.post(
    "",
    response_model=AnalyzeResponse,
    status_code=status.HTTP_200_OK,
    summary="Analyze waste image (M2 Vision + M3 Recovery)",
    description=(
        "Full end-to-end pipeline: uploads image, runs YOLOv8 deep learning "
        "classification, OpenCV condition & contamination heuristics, computes "
        "Circularity Score (0-100), estimates INR reference economic recovery range, "
        "persists the report, and returns actionable recovery recommendations."
    ),
)
async def analyze_waste(
    file: UploadFile = File(..., description="Waste image (JPG, PNG, or WebP)"),
    quantity_kg: float = Form(default=1.0, ge=0.1, le=500.0, description="Estimated weight in kg"),
    latitude: float = Form(default=13.1672, ge=-90.0, le=90.0, description="Collection latitude"),
    longitude: float = Form(default=77.5348, ge=-180.0, le=180.0, description="Collection longitude"),
    recorded_at: Optional[str] = Form(default=None, description="ISO 8601 timestamp"),
    user_id: Optional[int] = Form(default=None, description="Reporter user ID"),
    notes: Optional[str] = Form(default=None, description="Optional notes"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: None = Depends(rate_limit("analyze", settings.RATE_LIMIT_ANALYZE)),
):
    # 1. Validate and save image
    try:
        image_path = await report_service.save_upload_image(file)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Parse timestamp
    timestamp = datetime.now()
    if recorded_at:
        try:
            timestamp = datetime.fromisoformat(recorded_at)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid timestamp format: '{recorded_at}'. Use ISO 8601.",
            )

    # 2. Module M2: Run YOLO Deep Learning Inference
    try:
        detector = vision_service.get_yolo_detector()
        detection_result = detector.detect(image_path)
    except Exception as exc:
        report_service.remove_saved_upload(image_path)
        logger.error("Vision analysis failed: %s", type(exc).__name__)
        raise HTTPException(status_code=500, detail="Image analysis failed.") from exc
    material_type = detection_result["material_type"]
    confidence = detection_result["confidence"]
    bounding_boxes = detection_result.get("bounding_boxes", [])
    model_version = detection_result.get("model_version", "yolov8-waste-v1")

    # 3. OpenCV Condition & Contamination Heuristics
    try:
        cv_result = cv_heuristics.analyze_condition_and_contamination(image_path)
    except Exception as exc:
        report_service.remove_saved_upload(image_path)
        logger.error("Image quality analysis failed: %s", type(exc).__name__)
        raise HTTPException(status_code=500, detail="Image quality analysis failed.") from exc
    condition_grade = cv_result["condition_grade"]
    condition_score = cv_result["condition_score"]
    contamination_pct = cv_result["contamination_pct"]
    contamination_level = cv_result["contamination_level"]

    # 4. Module M3: Circularity Score & Reference Value Evaluation
    try:
        recovery_result = recovery_service.evaluate_recovery(
            db,
            material_type=material_type,
            condition_grade=condition_grade,
            condition_score=condition_score,
            contamination_pct=contamination_pct,
            quantity_kg=quantity_kg,
        )
    except Exception as exc:
        report_service.remove_saved_upload(image_path)
        logger.error("Recovery assessment failed: %s", type(exc).__name__)
        raise HTTPException(status_code=500, detail="Recovery assessment failed.") from exc

    # 5. Persist Report, Detection, and Recovery Assessment in a Single Transaction
    try:
        # Create WasteReport
        report = WasteReport(
            user_id=current_user.id,
            image_path=image_path,
            quantity_kg=Decimal(str(round(quantity_kg, 2))),
            latitude=Decimal(str(round(latitude, 7))),
            longitude=Decimal(str(round(longitude, 7))),
            recorded_at=timestamp,
            status=ReportStatus.PROCESSED,
            notes=notes,
        )
        db.add(report)
        db.flush()

        # Create Detection
        detection = Detection(
            report_id=report.id,
            material_type=material_type,
            confidence=confidence,
            condition_grade=condition_grade,
            contamination_level=contamination_level,
            contamination_pct=contamination_pct,
            bounding_boxes=bounding_boxes,
            model_version=model_version,
        )
        db.add(detection)

        # Create Recovery Assessment
        assessment = RecoveryAssessment(
            report_id=report.id,
            recoverability_level=recovery_result["recoverability_level"],
            reference_value_min=recovery_result["reference_value_min"],
            reference_value_max=recovery_result["reference_value_max"],
            circularity_score=recovery_result["circularity_score"],
            recommended_pathway=recovery_result["recommended_pathway"],
            calculation_breakdown=recovery_result["calculation_breakdown"],
        )
        db.add(assessment)

        db.commit()
        db.refresh(report)

        logger.info(
            f"Analyzed waste report id={report.id}: material={material_type}, "
            f"score={recovery_result['circularity_score']}, "
            f"range=INR {recovery_result['reference_value_min']}-{recovery_result['reference_value_max']}"
        )

    except Exception as e:
        db.rollback()
        report_service.remove_saved_upload(image_path)
        logger.error("Database error saving analysis for report: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save analysis results to database.",
        )

    # Normalize image URL for static serving
    img_filename = image_path.replace("\\", "/").split("/")[-1]
    image_url = f"/uploads/{img_filename}"

    return AnalyzeResponse(
        report_id=report.id,
        report_uid=report.report_uid,
        image_url=image_url,
        quantity_kg=report.quantity_kg,
        latitude=report.latitude,
        longitude=report.longitude,
        recorded_at=report.recorded_at,
        status=report.status.value if hasattr(report.status, "value") else str(report.status),
        detection=DetectionResponse(
            material_type=detection.material_type,
            confidence=detection.confidence,
            condition_grade=detection.condition_grade,
            contamination_level=(
                detection.contamination_level.value
                if hasattr(detection.contamination_level, "value")
                else str(detection.contamination_level)
            ),
            contamination_pct=detection.contamination_pct,
            bounding_boxes=detection.bounding_boxes,
            model_version=detection.model_version,
        ),
        recovery=AnalyzeRecoveryDetail(
            recoverability_level=(
                assessment.recoverability_level.value
                if hasattr(assessment.recoverability_level, "value")
                else str(assessment.recoverability_level)
            ),
            circularity_score=assessment.circularity_score,
            reference_value_min_inr=assessment.reference_value_min,
            reference_value_max_inr=assessment.reference_value_max,
            quantity_kg=quantity_kg,
            recommended_pathway=assessment.recommended_pathway,
            calculation_breakdown=assessment.calculation_breakdown,
        ),
    )
