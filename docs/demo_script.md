# Five-Minute WasteLens AI Demonstration Script

## 0:00–0:30 — Introduction

“WasteLens AI 0.1 is a circular-resource decision-support system. It connects waste collection, AI detection, quality assessment, recovery valuation, analytics, and policy simulation.”

## 0:30–1:00 — Login

Open the application and sign in with a provisioned isolated/demo account. Explain that public registration creates citizen accounts, while the dashboard is administrator-only.

## 1:00–2:00 — Capture and Analyze

1. Open **Capture & Log**.
2. Select the PET bottle image.
3. Show the image preview.
4. Enter an estimated quantity.
5. Select a Bengaluru location preset.
6. Click **Analyze Waste**.

Explain that the request is sent to FastAPI and processed by YOLOv8 and OpenCV.

## 2:00–3:00 — Analysis Result

Show:

- Detected material.
- Confidence and bounding box.
- Condition grade.
- Contamination percentage.
- Circularity score.
- Indicative INR reference value.
- Recommended recovery pathway.

Explain that reference values are decision-support benchmarks, not guaranteed market prices.

## 3:00–4:15 — Admin Dashboard

Open **Admin Dashboard** and show:

- KPI cards.
- Material composition.
- Historical trends.
- Hotspot map.
- Forecast section.
- What-If simulator.
- Recommendations and material reference table.

Explain that dashboard APIs require administrator authorization.

## 4:15–4:40 — Security

Demonstrate sign out and explain:

- JWT logout revokes the current token.
- A revoked token cannot access protected APIs.
- Users cannot view other users’ reports.

## 4:40–5:00 — Testing and conclusion

“The system was verified with 62 backend tests and 8 Playwright browser tests across desktop and mobile viewport sizes. Testing used isolated SQLite and did not modify production data.”