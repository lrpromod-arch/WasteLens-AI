"""
Phase 4 Tests — Module M2 (Vision) + Module M3 (Recovery Assessment) + /api/analyze.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.models.enums import ContaminationLevel, RecoverabilityLevel
from backend.app.services import cv_heuristics, recovery_service, vision_service


class TestCVHeuristics:
    """Tests for OpenCV condition & contamination analysis."""

    def test_heuristics_with_sample_image(self, tmp_path):
        import cv2
        import numpy as np

        # Create a simple test image (uniform clean image)
        img = np.full((300, 300, 3), 200, dtype=np.uint8)
        img_path = str(tmp_path / "clean_test.jpg")
        cv2.imwrite(img_path, img)

        result = cv_heuristics.analyze_condition_and_contamination(img_path)
        assert result["condition_grade"] in ["Clean", "Moderate", "Degraded"]
        assert result["condition_score"] in [Decimal("100.00"), Decimal("65.00"), Decimal("30.00")]
        assert 0.0 <= float(result["contamination_pct"]) <= 100.0
        assert result["contamination_level"] in [
            ContaminationLevel.LOW,
            ContaminationLevel.MEDIUM,
            ContaminationLevel.HIGH,
        ]

    def test_heuristics_nonexistent_file_fallback(self):
        result = cv_heuristics.analyze_condition_and_contamination("nonexistent_image.jpg")
        assert result["condition_grade"] == "Clean"
        assert result["condition_score"] == Decimal("100.00")
        assert result["contamination_pct"] == Decimal("5.00")
        assert result["contamination_level"] == ContaminationLevel.LOW


class TestRecoveryService:
    """Tests for Module M3 Circularity Score and INR reference valuation."""

    def test_circularity_score_formula(self, db_session: Session, seed_materials):
        result = recovery_service.evaluate_recovery(
            db_session,
            material_type="PET plastic",
            condition_grade="Clean",
            condition_score=Decimal("100.00"),
            contamination_pct=Decimal("10.00"),
            quantity_kg=2.0,
        )

        # Expected:
        # base_recyclability for PET = 90.0
        # Score = 0.40 * 90.0 + 0.35 * (100 - 10) + 0.25 * 100
        #       = 36.0 + 31.5 + 25.0 = 92.5
        assert float(result["circularity_score"]) == pytest.approx(92.5, abs=0.5)
        assert result["recoverability_level"] == RecoverabilityLevel.HIGH
        assert float(result["reference_value_min"]) > 0
        assert float(result["reference_value_max"]) > float(result["reference_value_min"])
        assert "Mechanical" in result["recommended_pathway"]

    def test_high_contamination_diverts_to_rdf(self, db_session: Session, seed_materials):
        result = recovery_service.evaluate_recovery(
            db_session,
            material_type="PET plastic",
            condition_grade="Degraded",
            condition_score=Decimal("30.00"),
            contamination_pct=Decimal("70.00"),
            quantity_kg=1.0,
        )

        assert result["recoverability_level"] == RecoverabilityLevel.LOW
        assert "Refuse Derived Fuel" in result["recommended_pathway"] or "RDF" in result["recommended_pathway"]

    def test_material_code_resolution(self):
        assert recovery_service._resolve_material_code("PET plastic bottle") == "PET_PLASTIC"
        assert recovery_service._resolve_material_code("Brown Cardboard Box") == "CARDBOARD"
        assert recovery_service._resolve_material_code("Glass Container") == "GLASS"
        assert recovery_service._resolve_material_code("Unknown Scrap") == "OTHER"


class TestVisionService:
    """Tests for YOLO detector and heuristic fallback."""

    def test_detector_singleton(self):
        d1 = vision_service.get_yolo_detector()
        d2 = vision_service.get_yolo_detector()
        assert d1 is d2

    def test_detection_runs_and_returns_valid_structure(self, tmp_path):
        import cv2
        import numpy as np

        img = np.zeros((200, 200, 3), dtype=np.uint8)
        img_path = str(tmp_path / "test_detect.jpg")
        cv2.imwrite(img_path, img)

        detector = vision_service.get_yolo_detector()
        res = detector.detect(img_path)
        assert "material_type" in res
        assert "confidence" in res
        assert "bounding_boxes" in res
        assert float(res["confidence"]) > 0.0


class TestAnalyzeEndpoint:
    """Integration test for POST /api/analyze."""

    def test_analyze_endpoint_end_to_end(
        self, client: TestClient, sample_image, seed_materials, cleanup_test_uploads
    ):
        filename, buf, content_type = sample_image
        resp = client.post(
            "/api/analyze",
            files={"file": (filename, buf, content_type)},
            data={
                "quantity_kg": "3.5",
                "latitude": "13.1672",
                "longitude": "77.5348",
                "notes": "Presidency campus test collection batch",
            },
        )
        assert resp.status_code == 200
        data = resp.json()

        # Check top-level response fields
        assert data["report_id"] is not None
        assert data["report_uid"] is not None
        assert "/uploads/" in data["image_url"]
        assert float(data["quantity_kg"]) == pytest.approx(3.5, abs=0.01)
        assert data["status"] == "PROCESSED"

        # Check Module M2 detection payload
        detection = data["detection"]
        assert detection["material_type"] is not None
        assert float(detection["confidence"]) > 0.0
        assert detection["condition_grade"] in ["Clean", "Moderate", "Degraded"]
        assert detection["contamination_level"] in ["LOW", "MEDIUM", "HIGH"]
        assert float(detection["contamination_pct"]) >= 0.0

        # Check Module M3 recovery payload
        recovery = data["recovery"]
        assert recovery["recoverability_level"] in ["HIGH", "MEDIUM", "LOW"]
        assert 0.0 <= float(recovery["circularity_score"]) <= 100.0
        assert float(recovery["reference_value_min_inr"]) >= 0.0
        assert float(recovery["reference_value_max_inr"]) >= float(recovery["reference_value_min_inr"])
        assert recovery["recommended_pathway"] is not None
        assert "reference value" in recovery["value_disclaimer"].lower()

    def test_analyze_missing_file_fails(self, client: TestClient):
        resp = client.post("/api/analyze", data={"quantity_kg": "2.0"})
        assert resp.status_code == 422
