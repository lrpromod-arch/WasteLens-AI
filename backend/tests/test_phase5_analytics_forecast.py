"""
Phase 5 Tests — Module M4 (Spatial Analytics & Trends),
Module M5 (Forecasting), and Module M6 (Decision Support / What-If).
"""

from __future__ import annotations

from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.models.enums import ContaminationLevel, ImpactLevel, RecoverabilityLevel, ReportStatus
from backend.app.models.models import Detection, Recommendation, RecoveryAssessment, WasteReport
from backend.app.services import analytics_service, decision_service, forecast_service


@pytest.fixture()
def populate_sample_analytics_data(db_session: Session, seed_materials):
    """Seed 15 sample reports with spatial clusters and detections for testing."""
    now = datetime.now()

    # Create 2 spatial clusters:
    # Cluster A: ~13.167, 77.534 (Presidency University, 8 reports)
    # Cluster B: ~12.935, 77.624 (Koramangala, 7 reports)
    reports = []
    for i in range(8):
        t = now - timedelta(days=i * 2)
        r = WasteReport(
            report_uid=f"test-uid-a-{i}",
            image_path=f"uploads/test_a_{i}.jpg",
            quantity_kg=Decimal("4.5"),
            latitude=Decimal(str(13.1672 + (i * 0.0005))),
            longitude=Decimal(str(77.5348 + (i * 0.0005))),
            recorded_at=t,
            status=ReportStatus.PROCESSED,
        )
        db_session.add(r)
        db_session.flush()

        d = Detection(
            report_id=r.id,
            material_type="PET plastic",
            confidence=Decimal("0.92"),
            condition_grade="Clean",
            contamination_level=ContaminationLevel.LOW,
            contamination_pct=Decimal("8.0"),
            model_version="yolov8n-test",
        )
        db_session.add(d)

        ra = RecoveryAssessment(
            report_id=r.id,
            recoverability_level=RecoverabilityLevel.HIGH,
            reference_value_min=Decimal("45.00"),
            reference_value_max=Decimal("75.00"),
            circularity_score=Decimal("88.50"),
            recommended_pathway="Mechanical Plastic Recycling",
        )
        db_session.add(ra)
        reports.append(r)

    for j in range(7):
        t = now - timedelta(days=j * 3)
        r = WasteReport(
            report_uid=f"test-uid-b-{j}",
            image_path=f"uploads/test_b_{j}.jpg",
            quantity_kg=Decimal("8.0"),
            latitude=Decimal(str(12.9352 + (j * 0.0004))),
            longitude=Decimal(str(77.6245 + (j * 0.0004))),
            recorded_at=t,
            status=ReportStatus.PROCESSED,
        )
        db_session.add(r)
        db_session.flush()

        d = Detection(
            report_id=r.id,
            material_type="cardboard",
            confidence=Decimal("0.89"),
            condition_grade="Moderate",
            contamination_level=ContaminationLevel.MEDIUM,
            contamination_pct=Decimal("22.0"),
            model_version="yolov8n-test",
        )
        db_session.add(d)

        ra = RecoveryAssessment(
            report_id=r.id,
            recoverability_level=RecoverabilityLevel.HIGH,
            reference_value_min=Decimal("60.00"),
            reference_value_max=Decimal("95.00"),
            circularity_score=Decimal("78.00"),
            recommended_pathway="Pulp Recycling",
        )
        db_session.add(ra)
        reports.append(r)

    # Add sample recommendation
    rec = Recommendation(
        title="Test Policy Recommendation",
        category="INFRASTRUCTURE",
        description="Deploy test color-coded bins.",
        impact_level=ImpactLevel.HIGH,
        target_audience="Campus Manager",
        is_active=True,
    )
    db_session.add(rec)
    db_session.commit()
    return reports


class TestAnalyticsService:
    """Tests for Module M4 analytics service functions."""

    def test_get_summary(self, db_session: Session, populate_sample_analytics_data):
        summary = analytics_service.get_summary(db_session)
        assert summary["total_reports"] == 15
        assert summary["total_quantity_kg"] > 0
        assert summary["recyclable_share_pct"] == 100.0  # All high recoverability
        assert summary["average_circularity_score"] > 70.0
        assert summary["top_material"] in ["PET plastic", "cardboard"]

    def test_detect_hotspots_dbscan(self, db_session: Session, populate_sample_analytics_data):
        result = analytics_service.detect_hotspots(db_session, eps=0.015, min_samples=3)
        assert result["total_clusters"] >= 2  # Presidency and Koramangala
        for h in result["hotspots"]:
            assert h["report_count"] >= 3
            assert h["total_quantity_kg"] > 0
            assert h["severity_score"] > 0
            assert h["centroid_lat"] > 12.0
            assert h["centroid_lng"] > 77.0

    def test_get_trends(self, db_session: Session, populate_sample_analytics_data):
        trends = analytics_service.get_trends(db_session, days=30)
        assert len(trends["timeline"]) > 0
        assert len(trends["composition"]) >= 2
        total_share = sum(item["share_pct"] for item in trends["composition"])
        assert float(total_share) == pytest.approx(100.0, abs=1.0)


class TestForecastService:
    """Tests for Module M5 forecasting service."""

    def test_generate_forecast_with_data(self, db_session: Session, populate_sample_analytics_data):
        forecast = forecast_service.generate_forecast(db_session, horizon_days=7)
        assert forecast["horizon_days"] == 7
        assert len(forecast["forecast"]) == 7
        assert forecast["mae_score"] >= 0.0
        assert forecast["rmse_score"] >= 0.0
        assert "%" in forecast["growth_indicator"]

        for pt in forecast["forecast"]:
            assert pt["predicted_kg"] > 0
            assert pt["lower_bound_kg"] <= pt["predicted_kg"]
            assert pt["upper_bound_kg"] >= pt["predicted_kg"]


class TestDecisionService:
    """Tests for Module M6 What-If simulation and recommendations."""

    def test_simulate_whatif(self, db_session: Session, populate_sample_analytics_data):
        res = decision_service.simulate_whatif(
            db_session, segregation_improvement_pct=25.0, timeframe_days=30
        )
        assert res["segregation_improvement_pct"] == 25.0
        assert res["baseline"]["segregated_volume_kg"] > 0
        assert res["simulated"]["segregated_volume_kg"] >= res["baseline"]["segregated_volume_kg"]
        assert res["delta"]["volume_gain_kg"] >= 0.0
        assert "25%" in res["policy_summary"]

    def test_list_recommendations(self, db_session: Session, populate_sample_analytics_data):
        recs = decision_service.list_recommendations(db_session)
        assert len(recs) >= 1
        assert recs[0].title == "Test Policy Recommendation"


class TestPhase5Endpoints:
    """Integration tests for all Phase 5 REST endpoints."""

    def test_get_analytics_summary(self, client: TestClient, populate_sample_analytics_data):
        resp = client.get("/api/analytics/summary")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total_reports"] == 15
        assert "recyclable_share_pct" in data

    def test_get_analytics_hotspots(self, client: TestClient, populate_sample_analytics_data):
        resp = client.get("/api/analytics/hotspots?eps=0.015&min_samples=3")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total_clusters"] >= 2

    def test_get_analytics_trends(self, client: TestClient, populate_sample_analytics_data):
        resp = client.get("/api/analytics/trends?days=30")
        assert resp.status_code == 200
        data = resp.json()
        assert "timeline" in data
        assert "composition" in data

    def test_get_forecast(self, client: TestClient, populate_sample_analytics_data):
        resp = client.get("/api/forecast?horizon_days=7")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["forecast"]) == 7
        assert "growth_indicator" in data

    def test_post_whatif(self, client: TestClient, populate_sample_analytics_data):
        resp = client.post(
            "/api/whatif",
            json={"segregation_improvement_pct": 20.0, "timeframe_days": 30},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "baseline" in data
        assert "simulated" in data
        assert "delta" in data

    def test_get_recommendations(self, client: TestClient, populate_sample_analytics_data):
        resp = client.get("/api/recommendations")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) >= 1
        assert data[0]["title"] == "Test Policy Recommendation"
