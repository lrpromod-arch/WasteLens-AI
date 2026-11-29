"""
Tests for the report service layer (business logic, not HTTP).
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from backend.app.models.enums import ReportStatus
from backend.app.services import report_service


class TestCreateReport:
    """Tests for report_service.create_report."""

    def test_create_basic_report(self, db_session: Session):
        report = report_service.create_report(
            db_session,
            image_path="test/image.jpg",
            quantity_kg=2.5,
            latitude=13.1672,
            longitude=77.5348,
        )
        assert report.id is not None
        assert report.report_uid is not None
        assert len(report.report_uid) == 36  # UUID4 format
        assert report.quantity_kg == Decimal("2.5")
        assert report.status == ReportStatus.PENDING

    def test_create_report_with_all_fields(self, db_session: Session):
        ts = datetime(2026, 10, 15, 14, 30, 0)
        report = report_service.create_report(
            db_session,
            image_path="test/full_report.png",
            quantity_kg=5.0,
            latitude=12.9716,
            longitude=77.5946,
            recorded_at=ts,
            user_id=None,
            notes="Test note for Bengaluru collection",
        )
        assert report.recorded_at == ts
        assert report.notes == "Test note for Bengaluru collection"
        assert float(report.latitude) == pytest.approx(12.9716, abs=1e-4)
        assert float(report.longitude) == pytest.approx(77.5946, abs=1e-4)

    def test_create_report_defaults(self, db_session: Session):
        report = report_service.create_report(
            db_session,
            image_path="test/defaults.jpg",
        )
        assert float(report.quantity_kg) == pytest.approx(1.0, abs=0.01)
        assert report.recorded_at is not None
        assert report.user_id is None


class TestGetReport:
    """Tests for report_service.get_report_by_id."""

    def test_get_existing_report(self, db_session: Session):
        created = report_service.create_report(
            db_session, image_path="test/get_test.jpg"
        )
        fetched = report_service.get_report_by_id(db_session, created.id)
        assert fetched is not None
        assert fetched.id == created.id
        assert fetched.report_uid == created.report_uid

    def test_get_nonexistent_report(self, db_session: Session):
        result = report_service.get_report_by_id(db_session, 99999)
        assert result is None


class TestListReports:
    """Tests for report_service.list_reports with pagination."""

    def test_list_empty(self, db_session: Session):
        result = report_service.list_reports(db_session)
        assert result["total"] == 0
        assert result["reports"] == []
        assert result["page"] == 1

    def test_list_multiple_reports(self, db_session: Session):
        for i in range(5):
            report_service.create_report(
                db_session, image_path=f"test/list_{i}.jpg"
            )
        result = report_service.list_reports(db_session)
        assert result["total"] == 5
        assert len(result["reports"]) == 5

    def test_pagination(self, db_session: Session):
        for i in range(15):
            report_service.create_report(
                db_session, image_path=f"test/page_{i}.jpg"
            )
        page1 = report_service.list_reports(db_session, page=1, per_page=10)
        assert len(page1["reports"]) == 10
        assert page1["total"] == 15

        page2 = report_service.list_reports(db_session, page=2, per_page=10)
        assert len(page2["reports"]) == 5


class TestDeleteReport:
    """Tests for report_service.delete_report."""

    def test_delete_existing_report(self, db_session: Session):
        report = report_service.create_report(
            db_session, image_path="test/delete_test.jpg"
        )
        result = report_service.delete_report(db_session, report.id)
        assert result is True
        assert report_service.get_report_by_id(db_session, report.id) is None

    def test_delete_nonexistent_report(self, db_session: Session):
        result = report_service.delete_report(db_session, 99999)
        assert result is False


class TestGetReportCount:
    """Tests for report_service.get_report_count."""

    def test_count_empty(self, db_session: Session):
        assert report_service.get_report_count(db_session) == 0

    def test_count_after_inserts(self, db_session: Session):
        for i in range(3):
            report_service.create_report(
                db_session, image_path=f"test/count_{i}.jpg"
            )
        assert report_service.get_report_count(db_session) == 3
