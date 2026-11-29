"""
Integration tests for the FastAPI endpoints:
  - POST   /api/reports
  - GET    /api/reports
  - GET    /api/reports/{id}
  - DELETE /api/reports/{id}
  - GET    /api/materials
  - GET    /api/materials/{code}
  - GET    /
  - GET    /health
"""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient


class TestRootAndHealth:
    """Tests for root and health check endpoints."""

    def test_root(self, client: TestClient):
        resp = client.get("/")
        assert resp.status_code == 200
        data = resp.json()
        assert data["project"] == "WasteLense0.1"
        assert "api_base" in data

    def test_health(self, client: TestClient):
        resp = client.get("/health")
        assert resp.status_code == 200
        assert resp.json()["status"] == "healthy"


class TestReportsEndpoints:
    """Integration tests for /api/reports CRUD."""

    def test_create_report_with_image(
        self, client: TestClient, sample_image, cleanup_test_uploads
    ):
        filename, buf, content_type = sample_image
        resp = client.post(
            "/api/reports",
            files={"file": (filename, buf, content_type)},
            data={
                "quantity_kg": "2.5",
                "latitude": "13.1672",
                "longitude": "77.5348",
            },
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["report_uid"] is not None
        assert float(data["quantity_kg"]) == pytest.approx(2.5, abs=0.01)
        assert data["status"] == "PENDING"

    def test_create_report_no_file(self, client: TestClient):
        resp = client.post("/api/reports", data={"quantity_kg": "1.0"})
        assert resp.status_code == 422  # Validation error — file is required

    def test_create_report_invalid_extension(self, client: TestClient):
        buf = io.BytesIO(b"not an image")
        resp = client.post(
            "/api/reports",
            files={"file": ("test.txt", buf, "text/plain")},
            data={"quantity_kg": "1.0"},
        )
        assert resp.status_code == 400
        assert "Unsupported image format" in resp.json()["detail"]

    def test_list_reports_empty(self, client: TestClient):
        resp = client.get("/api/reports")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 0
        assert data["reports"] == []
        assert data["page"] == 1

    def test_list_reports_with_data(
        self, client: TestClient, sample_image, cleanup_test_uploads
    ):
        # Create two reports
        for _ in range(2):
            filename, buf, ct = sample_image
            buf.seek(0)
            client.post(
                "/api/reports",
                files={"file": (filename, buf, ct)},
                data={"quantity_kg": "1.0"},
            )

        resp = client.get("/api/reports")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 2
        assert len(data["reports"]) == 2

    def test_get_report_by_id(
        self, client: TestClient, sample_image, cleanup_test_uploads
    ):
        filename, buf, ct = sample_image
        create_resp = client.post(
            "/api/reports",
            files={"file": (filename, buf, ct)},
            data={"quantity_kg": "3.0"},
        )
        report_id = create_resp.json()["id"]

        resp = client.get(f"/api/reports/{report_id}")
        assert resp.status_code == 200
        assert resp.json()["id"] == report_id

    def test_get_report_not_found(self, client: TestClient):
        resp = client.get("/api/reports/99999")
        assert resp.status_code == 404

    def test_delete_report(
        self, client: TestClient, sample_image, cleanup_test_uploads
    ):
        filename, buf, ct = sample_image
        create_resp = client.post(
            "/api/reports",
            files={"file": (filename, buf, ct)},
            data={"quantity_kg": "1.0"},
        )
        report_id = create_resp.json()["id"]

        del_resp = client.delete(f"/api/reports/{report_id}")
        assert del_resp.status_code == 200
        assert "deleted" in del_resp.json()["message"].lower()

        # Confirm it's gone
        get_resp = client.get(f"/api/reports/{report_id}")
        assert get_resp.status_code == 404

    def test_delete_report_not_found(self, client: TestClient):
        resp = client.delete("/api/reports/99999")
        assert resp.status_code == 404

    def test_pagination_params(
        self, client: TestClient, sample_image, cleanup_test_uploads
    ):
        # Create 3 reports
        for _ in range(3):
            filename, buf, ct = sample_image
            buf.seek(0)
            client.post(
                "/api/reports",
                files={"file": (filename, buf, ct)},
                data={"quantity_kg": "1.0"},
            )

        resp = client.get("/api/reports?page=1&per_page=2")
        data = resp.json()
        assert data["total"] == 3
        assert len(data["reports"]) == 2
        assert data["page"] == 1
        assert data["per_page"] == 2


class TestMaterialsEndpoints:
    """Integration tests for /api/materials read-only endpoints."""

    def test_list_materials_empty(self, client: TestClient):
        resp = client.get("/api/materials")
        assert resp.status_code == 200
        assert resp.json() == []

    def test_list_materials_with_seed(
        self, client: TestClient, seed_materials
    ):
        resp = client.get("/api/materials")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 3
        codes = {m["material_code"] for m in data}
        assert "PET_PLASTIC" in codes
        assert "CARDBOARD" in codes
        assert "GLASS" in codes

    def test_get_material_by_code(
        self, client: TestClient, seed_materials
    ):
        resp = client.get("/api/materials/PET_PLASTIC")
        assert resp.status_code == 200
        data = resp.json()
        assert data["material_code"] == "PET_PLASTIC"
        assert float(data["base_recyclability"]) == pytest.approx(90.0, abs=0.1)

    def test_get_material_case_insensitive(
        self, client: TestClient, seed_materials
    ):
        resp = client.get("/api/materials/pet_plastic")
        assert resp.status_code == 200

    def test_get_material_not_found(self, client: TestClient):
        resp = client.get("/api/materials/NONEXISTENT")
        assert resp.status_code == 404
