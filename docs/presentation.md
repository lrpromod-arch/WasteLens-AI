# WasteLens AI 0.1 — Presentation Outline

## Slide 1 — Title

**WasteLens AI 0.1**
Intelligent Waste-to-Value Analytics and Circular Resource Recovery Decision Support System

Presidency University, Bengaluru — BCA Final-Year Mini Project

## Slide 2 — Problem

- Waste collection, classification, valuation, and forecasting are disconnected.
- Manual records do not explain material quality or recovery potential.
- Administrators need evidence for segregation and recovery decisions.

## Slide 3 — Objectives

- Capture geo-tagged waste imagery.
- Detect material type using YOLOv8.
- Assess condition and contamination using OpenCV.
- Calculate circularity and reference recovery value.
- Provide analytics, forecasts, hotspots, and What-If decisions.

## Slide 4 — System Architecture

Show the architecture diagram from `docs/submission_report.md`:

```text
React SPA → FastAPI → YOLOv8/OpenCV → Recovery Service → MySQL
                                      ↘ Analytics/Forecast/Decision Support
```

## Slide 5 — User Workflow

1. Register/login.
2. Upload or capture an image.
3. Enter quantity and location.
4. Submit for AI analysis.
5. Review detection, score, value, and pathway.

## Slide 6 — AI Methodology

- YOLOv8 classification and bounding boxes.
- OpenCV condition and contamination heuristics.
- Transparent circularity formula.
- Material reference matrix for indicative INR ranges.

## Slide 7 — Admin Decision Support

- KPI summary.
- Composition and historical trends.
- DBSCAN hotspot map.
- Baseline/forecast view.
- What-If segregation simulator.
- Recovery recommendations.

## Slide 8 — Security

- Bcrypt password hashing.
- JWT authentication.
- Server-side JWT revocation.
- Citizen ownership checks.
- Admin-only analytics endpoints.
- Redis-backed rate limiting prepared for production.

## Slide 9 — Testing

- 62 backend tests passed.
- 8 Playwright browser tests passed.
- Five responsive viewport sizes checked.
- Ruff, lint, build, and npm audit passed.
- Tests use isolated SQLite and temporary uploads.

## Slide 10 — Conclusion and Future Work

- Connects waste imagery to recovery decisions.
- Provides transparent and inspectable outputs.
- Future: production Redis, object storage, malware scanning, monitoring, and job queues.