# WasteLens AI 0.1 — Viva Questions and Answers

## 1. What problem does WasteLens solve?

It connects waste-image collection with material detection, quality assessment, recovery valuation, analytics, forecasting, and operational recommendations.

## 2. Why use YOLOv8?

YOLOv8 provides fast object detection and bounding boxes. The service can use custom weights when available and a pretrained mapped fallback otherwise.

## 3. What does OpenCV contribute?

OpenCV estimates image condition and contamination using measurable visual features such as edges, colour variation, and texture.

## 4. How is circularity calculated?

The system combines base material recyclability, contamination, and condition using a documented weighted formula.

## 5. Are the INR values real market prices?

No. They are configurable reference benchmarks for decision support and are explicitly labelled as non-guaranteed values.

## 6. What is DBSCAN used for?

DBSCAN groups nearby report coordinates into spatial waste hotspots and identifies noise points that do not belong to a cluster.

## 7. How does authentication work?

Passwords are bcrypt-hashed. Login returns an expiring JWT containing a unique token identifier. Logout stores the identifier in the token-revocation table.

## 8. How is authorization enforced?

FastAPI dependencies validate the user and role on the server. Citizen users can access only their own reports; admin endpoints require the administrator role.

## 9. How were tests isolated?

Backend and browser tests use SQLite, dependency overrides, temporary upload directories, and an isolated server. Production MySQL is not used for test writes.

## 10. What are the main limitations?

The system still needs production Redis configuration, object storage/malware scanning for public uploads, monitoring, and operational cleanup scheduling before deployment.

## 11. Why are baseline forecasts shown with limited data?

When insufficient historical records exist, the service returns a labelled baseline fallback rather than pretending to have a trained historical forecast.

## 12. What would you improve next?

Add production monitoring, distributed background jobs, object storage, malware scanning, staged migration automation, and a richer market-data integration.