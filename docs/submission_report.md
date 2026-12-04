# WasteLens AI 0.1

## Intelligent Waste-to-Value Analytics and Circular Resource Recovery Decision Support System

**Institution:** Presidency University, Bengaluru
**Programme:** BCA Final-Year Mini Project
**Project version:** WasteLens 0.1

## Abstract

WasteLens AI 0.1 is a decision-support system that connects waste-image collection, AI-based material detection, condition and contamination assessment, circularity scoring, reference-value estimation, spatial analytics, forecasting, and policy simulation in one application. The system accepts a geo-tagged waste image and estimated weight, processes the image using YOLOv8 and OpenCV-based heuristics, evaluates a transparent recovery formula, and presents the result through a React interface. Administrative analytics provide KPI summaries, material composition, historical trends, DBSCAN hotspot analysis, forecast projections, recommendations, and What-If scenario modelling.

The project also includes JWT authentication, server-side JWT revocation, citizen/admin role-based authorization, user-owned report access, protected admin endpoints, isolated SQLite automated testing, and production preparation documentation.

## Problem Statement

Waste collection records, material classification, recovery valuation, and facility decision-making are often handled as disconnected activities. This makes it difficult to understand which materials are being collected, how recoverable they are, where waste concentrations occur, and what operational actions may improve recovery outcomes.

## Objectives

1. Capture waste images with quantity and location metadata.
2. Detect waste material classes using YOLOv8.
3. Estimate physical condition and contamination using OpenCV heuristics.
4. Calculate a transparent circularity score from material, contamination, and condition factors.
5. Estimate an illustrative INR reference-value range.
6. Display individual analysis results and bounding-box overlays.
7. Provide administrator-only analytics and decision-support tools.
8. Protect users, reports, and administrative operations through authentication and authorization.
9. Validate the complete workflow using isolated SQLite browser tests.

## Proposed System

The system follows this pipeline:

```mermaid
flowchart LR
    A[Citizen uploads image, weight, location] --> B[FastAPI authentication and validation]
    B --> C[UUID upload storage]
    C --> D[YOLOv8 material detection]
    D --> E[OpenCV condition and contamination analysis]
    E --> F[Circularity and reference-value assessment]
    F --> G[Waste report, detection, assessment persistence]
    G --> H[Analysis result view]
    G --> I[Admin analytics and decision support]
```

## System Architecture

```mermaid
flowchart TD
    Browser[React + Vite SPA]
    Auth[JWT authentication and role authorization]
    API[FastAPI REST API]
    M1[M1 Collection and upload validation]
    M2[M2 YOLOv8 detection]
    M3[M3 OpenCV and circularity assessment]
    M4[M4 DBSCAN hotspots and Pandas trends]
    M5[M5 forecast service]
    M6[M6 recommendations and What-If simulator]
    DB[(MySQL wastelense0_1 in production)]
    SQLite[(Isolated SQLite in tests)]
    Files[(Protected upload storage)]
    Redis[(Redis rate-limit backend)]

    Browser --> Auth --> API
    API --> M1 --> Files
    M1 --> M2 --> M3
    API --> M4
    API --> M5
    API --> M6
    M1 --> DB
    M2 --> DB
    M3 --> DB
    M4 --> DB
    M5 --> DB
    M6 --> DB
    API -. tests .-> SQLite
    API -. production rate limiting .-> Redis
```

## User Roles and Security

### Citizen

- Registers through the public registration endpoint.
- Receives the `citizen` role.
- Can submit reports and access only owned reports.
- Cannot access analytics, forecasting, recommendations, materials, or What-If endpoints.

### Administrator

- Provisioned separately through `backend/scripts/provision_admin.py`.
- Can access all reports and admin-only decision-support endpoints.
- Uses the same JWT authentication system with role checks enforced by FastAPI dependencies.

### Token security

- Passwords use bcrypt hashing.
- JWTs contain a unique `jti`, subject, role, issue time, and expiry.
- Logout persists the token `jti` in `token_revocations`.
- Revoked or expired tokens cannot access protected endpoints.
- Expired revocations are removed by the standalone cleanup job.

## Use-Case Diagram

```mermaid
flowchart LR
    Citizen((Citizen))
    Admin((Administrator))
    System[WasteLens AI]

    Citizen -->|Register and login| System
    Citizen -->|Upload waste image| System
    Citizen -->|View owned analysis| System
    Citizen -->|Logout| System
    Admin -->|Login| System
    Admin -->|View all reports| System
    Admin -->|View KPI and trend analytics| System
    Admin -->|View hotspots and forecasts| System
    Admin -->|Run What-If scenarios| System
    Admin -->|View recommendations and material references| System
```

## Data Flow Diagram

```mermaid
flowchart TD
    U[User or administrator] --> UI[React frontend]
    UI -->|Bearer JWT + multipart data| API[FastAPI API]
    API --> V[Request validation and authorization]
    V --> IMG[OpenCV/YOLO image pipeline]
    IMG --> ASSESS[Recovery assessment service]
    ASSESS --> STORE[(Reports, detections, assessments)]
    STORE --> ANALYTICS[Analytics and forecast services]
    ANALYTICS --> UI
    API --> REV[(JWT revocation records)]
    API --> REDIS[(Redis rate limits in production)]
```

## Entity Relationship Summary

```mermaid
erDiagram
    USERS ||--o{ WASTE_REPORTS : owns
    WASTE_REPORTS ||--|| DETECTIONS : produces
    WASTE_REPORTS ||--|| RECOVERY_ASSESSMENTS : receives
    USERS ||--o{ TOKEN_REVOCATIONS : revokes

    USERS {
        int id PK
        string username UK
        string email UK
        string hashed_password
        string role
        boolean is_active
    }
    WASTE_REPORTS {
        int id PK
        int user_id FK
        string image_path
        decimal quantity_kg
        decimal latitude
        decimal longitude
        datetime recorded_at
        string status
    }
    DETECTIONS {
        int id PK
        int report_id FK
        string material_type
        decimal confidence
        string condition_grade
        decimal contamination_pct
    }
    RECOVERY_ASSESSMENTS {
        int id PK
        int report_id FK
        string recoverability_level
        decimal circularity_score
        decimal reference_value_min
        decimal reference_value_max
    }
    TOKEN_REVOCATIONS {
        int id PK
        string jti UK
        int user_id FK
        datetime expires_at
        datetime revoked_at
    }
```

## AI/ML Methodology

### YOLOv8

The vision service loads a custom model when available and otherwise uses a pretrained YOLOv8 fallback with COCO-to-waste category mapping. The output includes material class, confidence, bounding boxes, and model version.

### OpenCV heuristics

The condition/contamination service uses image properties such as edge density, colour variation, and image readability to estimate condition grade and contamination percentage. If image processing cannot decode an image, the service uses its explicit fallback behavior rather than changing the stored image or API contract.

### Circularity score

The implemented transparent formula is:

```text
Circularity Score =
  0.40 × base recyclability
  + 0.35 × (100 − contamination percentage)
  + 0.25 × condition score
```

### Analytics and forecasting

- DBSCAN identifies spatial clusters.
- Pandas aggregates daily volume and composition.
- Scikit-learn regression produces forecast values and MAE/RMSE indicators.
- The What-If service estimates scenario deltas from existing database data.

## Testing Results

The latest verified baseline includes:

- Backend pytest: **62 passed**
- Playwright browser tests: **8 passed**
- Ruff: **passed**
- Frontend lint: **passed**
- Production build: **passed**
- npm audit: **0 vulnerabilities**
- `git diff --check`: **passed**

Browser tests used an isolated SQLite database and temporary uploads. The production MySQL database was not used for test writes.

## Screenshots and Evidence

Playwright screenshots are stored under:

```text
frontend/test-results/screenshots/
```

Important examples include:

- `1920x1080-capture.png`
- `1920x1080-analysis.png`
- `1920x1080-dashboard.png`
- `390x844-capture.png`
- `390x844-analysis.png`
- `390x844-dashboard.png`

The JSON Playwright report is:

```text
frontend/test-results/playwright-report.json
```

## Conclusion

WasteLens AI 0.1 demonstrates an end-to-end waste-to-value pipeline connecting collection, computer vision, recovery assessment, analytics, forecasting, and decision support. The project also includes user authentication, role-based authorization, JWT revocation, isolated browser testing, and deployment preparation artifacts.

## Future Enhancements

1. Configure Redis in production for distributed rate limiting.
2. Add object storage and malware scanning for public upload workloads.
3. Add a production monitoring and alerting stack.
4. Add a distributed background job system for large image analysis workloads.
5. Add token-revocation cleanup scheduling and operational metrics.
6. Add a tested major-version upgrade plan for future framework dependencies.

## References

1. FastAPI documentation — https://fastapi.tiangolo.com/
2. React documentation — https://react.dev/
3. React Router documentation — https://reactrouter.com/
4. Ultralytics YOLO documentation — https://docs.ultralytics.com/
5. OpenCV documentation — https://docs.opencv.org/
6. Scikit-learn documentation — https://scikit-learn.org/
7. SQLAlchemy documentation — https://docs.sqlalchemy.org/
8. Alembic documentation — https://alembic.sqlalchemy.org/