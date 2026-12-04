# WasteLense0.1 — REST API Documentation

**API Title:** WasteLense0.1 API  
**Base URL:** `http://127.0.0.1:8000/api`  
**Interactive Swagger Docs:** `http://127.0.0.1:8000/docs`  
**ReDoc Reference:** `http://127.0.0.1:8000/redoc`

---

## 1. Authentication & Headers
- In development/evaluation mode, endpoints do not enforce bearer tokens to facilitate rapid testing and academic demonstration.
- Password reset uses email delivery. Configure `SMTP_HOST`, `SMTP_FROM`, and the other `SMTP_*` settings in `.env`; `PUBLIC_APP_URL` controls the link host. Reset links expire after 30 minutes and can only be used once.
- Content types:
  - Standard payloads: `application/json`
  - Upload endpoints (`/api/analyze`, `/api/reports`): `multipart/form-data`

---

## 2. Endpoints Summary

| Method | Endpoint | Description | Module |
|---|---|---|---|
| `POST` | `/api/auth/password-reset/request` | Request a one-time reset link by email | Auth |
| `POST` | `/api/auth/password-reset/confirm` | Set a new password using a reset token | Auth |
| `POST` | `/api/analyze` | Upload waste image + metadata $\rightarrow$ Full M2 YOLO detection & M3 recovery assessment | M1, M2, M3 |
| `POST` | `/api/reports` | Create manual waste collection log | M1 |
| `GET` | `/api/reports` | List historical waste reports (with pagination and filters) | M1 |
| `GET` | `/api/reports/{id}` | Retrieve specific waste report details including detection & assessment | M1, M2, M3 |
| `DELETE` | `/api/reports/{id}` | Delete waste report and associated image file | M1 |
| `GET` | `/api/analytics/summary` | Aggregate KPI statistics (total weight, recyclable %, report count, circularity avg) | M4 |
| `GET` | `/api/analytics/hotspots` | Spatial cluster centroids detected via DBSCAN from collection coordinates | M4 |
| `GET` | `/api/analytics/trends` | Time-series composition and recovery trajectory over selected timeframe | M4 |
| `GET` | `/api/forecast` | Predictive future waste volume projection with MAE/RMSE error metrics | M5 |
| `POST` | `/api/whatif` | Simulate scenario outcome (e.g., $+20\%$ segregation $\rightarrow$ value & landfill impact) | M6 |
| `GET` | `/api/recommendations` | Active decision-support policies and circular economy recommendations | M6 |
| `GET` | `/api/materials` | List configurable reference table for waste materials and ₹/kg ranges | M3 |

---

## 3. Detailed Endpoint Specifications

### `POST /api/auth/password-reset/request`
Requests a password reset email. The response is the same whether or not the email belongs to an active account.

- **Request Body:**
```json
{
  "email": "reporter@example.com"
}
```

- **Response:** `202 Accepted`
```json
{
  "message": "If an account exists for that email, a password reset link will be sent."
}
```

### `POST /api/auth/password-reset/confirm`
Consumes a valid, one-time reset token and updates the password. Existing access tokens are invalidated.

- **Request Body:**
```json
{
  "token": "one-time-token-from-email",
  "password": "A new strong password"
}
```

- **Response:** `200 OK`
```json
{
  "message": "Password updated. You can now sign in with your new password."
}
```

### `POST /api/analyze`
Submits an image for automated end-to-end computer vision analysis and circular economic appraisal.

- **Request:** `multipart/form-data`
  - `file`: Binary image file (`image/jpeg`, `image/png`, `image/webp`, max 10MB)
  - `quantity_kg` (float, optional, default: `1.0`): Estimated weight in kilograms
  - `latitude` (float, optional, default: `13.1672`): Latitude of collection site
  - `longitude` (float, optional, default: `77.5348`): Longitude of collection site
  - `recorded_at` (ISO 8601 string, optional): Capture timestamp
  - `user_id` (integer, optional): Reporter identifier

- **Response:** `200 OK`
```json
{
  "report_id": 142,
  "report_uid": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "image_url": "/uploads/3fa85f64-5717-4562-b3fc-2c963f66afa6.jpg",
  "detection": {
    "material_type": "PET plastic",
    "confidence": 0.942,
    "condition_grade": "Clean",
    "contamination_pct": 8.5,
    "model_version": "yolov8n-waste-v1",
    "bounding_boxes": [
      {
        "box": [45, 60, 320, 410],
        "label": "PET plastic",
        "confidence": 0.942
      }
    ]
  },
  "recovery": {
    "recoverability_level": "HIGH",
    "circularity_score": 86.4,
    "reference_value_min_inr": 18.50,
    "reference_value_max_inr": 25.00,
    "quantity_kg": 1.0,
    "recommended_pathway": "Mechanical Recycling Stream",
    "value_disclaimer": "Reference value for decision support; not an open market guarantee."
  }
}
```

---

### `GET /api/analytics/summary`
Calculates high-level institutional metrics for admin dashboard cards.

- **Response:** `200 OK`
```json
{
  "total_reports": 1250,
  "total_quantity_kg": 4320.5,
  "recyclable_share_pct": 74.8,
  "average_circularity_score": 78.2,
  "active_hotspots_count": 5,
  "top_material": "cardboard"
}
```

---

### `GET /api/analytics/hotspots`
Runs or returns spatial clustering results.

- **Parameters:**
  - `eps` (float, optional, default: `0.015`): DBSCAN epsilon in coordinate space
  - `min_samples` (int, optional, default: `3`): Minimum reports to constitute a cluster

- **Response:** `200 OK`
```json
{
  "hotspots": [
    {
      "id": 1,
      "cluster_identifier": "CLUSTER_01",
      "centroid_lat": 13.1672,
      "centroid_lng": 77.5348,
      "report_count": 34,
      "total_quantity_kg": 145.2,
      "primary_waste_type": "PET plastic",
      "severity_score": 88.5
    }
  ]
}
```

---

### `POST /api/whatif`
Runs decision support scenario simulation.

- **Request Body:**
```json
{
  "segregation_improvement_pct": 20.0,
  "timeframe_days": 30
}
```

- **Response:** `200 OK`
```json
{
  "baseline": {
    "segregated_volume_kg": 2400.0,
    "recoverable_value_inr": 48000.0,
    "landfill_diversion_pct": 65.0
  },
  "simulated": {
    "segregated_volume_kg": 2880.0,
    "recoverable_value_inr": 61400.0,
    "landfill_diversion_pct": 78.0
  },
  "delta": {
    "volume_gain_kg": 480.0,
    "value_gain_inr": 13400.0,
    "diversion_gain_pct": 13.0
  }
}
```
