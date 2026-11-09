# WasteLense0.1 — Database Schema & ER Diagram

**Database Name:** `wastelense0_1`  
**RDBMS:** MySQL 8.0  
**ORM:** SQLAlchemy 2.0  
**Migration Tool:** Alembic

---

## 1. Entity Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--o{ WASTE_REPORTS : "submits"
    WASTE_REPORTS ||--|| DETECTIONS : "processed_by"
    WASTE_REPORTS ||--|| RECOVERY_ASSESSMENTS : "evaluated_into"
    MATERIAL_REFERENCE ||--o{ DETECTIONS : "classifies"
    HOTSPOTS ||--o{ WASTE_REPORTS : "groups"
    FORECASTS ||--o{ RECOMMENDATIONS : "triggers"

    USERS {
        int id PK
        string username
        string email
        string role
        datetime created_at
    }

    WASTE_REPORTS {
        int id PK
        string report_uid UK
        int user_id FK
        string image_path
        decimal quantity_kg
        decimal latitude
        decimal longitude
        datetime recorded_at
        string status
        datetime created_at
    }

    DETECTIONS {
        int id PK
        int report_id FK,UK
        string material_type
        decimal confidence
        string condition_grade
        decimal contamination_pct
        json bounding_boxes
        string model_version
        datetime created_at
    }

    RECOVERY_ASSESSMENTS {
        int id PK
        int report_id FK,UK
        string recoverability_level
        decimal reference_value_min
        decimal reference_value_max
        decimal circularity_score
        string recommended_pathway
        json calculation_breakdown
        datetime created_at
    }

    MATERIAL_REFERENCE {
        int id PK
        string material_code UK
        string material_name
        decimal base_recyclability
        decimal default_value_min_per_kg
        decimal default_value_max_per_kg
        string standard_pathway
        boolean is_active
        datetime updated_at
    }

    HOTSPOTS {
        int id PK
        string cluster_identifier
        decimal centroid_lat
        decimal centroid_lng
        int report_count
        decimal total_quantity_kg
        string primary_waste_type
        decimal severity_score
        datetime generated_at
    }

    FORECASTS {
        int id PK
        string target_metric
        string horizon_label
        date forecast_date
        decimal predicted_value
        decimal lower_bound
        decimal upper_bound
        decimal mae_score
        decimal rmse_score
        string model_type
        datetime created_at
    }

    RECOMMENDATIONS {
        int id PK
        string title
        string category
        string description
        string impact_level
        string target_audience
        boolean is_active
        datetime created_at
    }
```

---

## 2. Table DDL Overview

### 1. `users`
Tracks system actors (citizens, collection supervisors, facility managers, administrators).
- `id` (INT, PK, AUTO_INCREMENT)
- `username` (VARCHAR(50), UNIQUE, NOT NULL)
- `email` (VARCHAR(120), UNIQUE, NOT NULL)
- `role` (VARCHAR(20), DEFAULT 'citizen')
- `created_at` (DATETIME, DEFAULT CURRENT_TIMESTAMP)

### 2. `waste_reports`
Primary log of collected waste transactions containing spatial and image metadata.
- `id` (INT, PK, AUTO_INCREMENT)
- `report_uid` (VARCHAR(36), UNIQUE, NOT NULL)
- `user_id` (INT, FK -> users.id, NULLABLE)
- `image_path` (VARCHAR(255), NOT NULL)
- `quantity_kg` (DECIMAL(8,2), DEFAULT 1.00)
- `latitude` (DECIMAL(10,7), NOT NULL)
- `longitude` (DECIMAL(10,7), NOT NULL)
- `recorded_at` (DATETIME, NOT NULL)
- `status` (VARCHAR(30), DEFAULT 'PENDING')
- `created_at` (DATETIME, DEFAULT CURRENT_TIMESTAMP)

### 3. `detections`
Output of YOLO deep learning vision model and OpenCV condition heuristics.
- `id` (INT, PK, AUTO_INCREMENT)
- `report_id` (INT, FK -> waste_reports.id, UNIQUE, NOT NULL)
- `material_type` (VARCHAR(50), NOT NULL)
- `confidence` (DECIMAL(5,4), NOT NULL)
- `condition_grade` (VARCHAR(20), NOT NULL)  -- Clean, Moderate, Degraded
- `contamination_pct` (DECIMAL(5,2), NOT NULL) -- 0.00% to 100.00%
- `bounding_boxes` (JSON, NULLABLE)
- `model_version` (VARCHAR(50), DEFAULT 'yolov8n-waste-v1')
- `created_at` (DATETIME, DEFAULT CURRENT_TIMESTAMP)

### 4. `recovery_assessments`
Circularity score and INR economic recovery calculation results.
- `id` (INT, PK, AUTO_INCREMENT)
- `report_id` (INT, FK -> waste_reports.id, UNIQUE, NOT NULL)
- `recoverability_level` (VARCHAR(20), NOT NULL) -- HIGH, MEDIUM, LOW
- `reference_value_min` (DECIMAL(10,2), NOT NULL)
- `reference_value_max` (DECIMAL(10,2), NOT NULL)
- `circularity_score` (DECIMAL(5,2), NOT NULL) -- 0.00 to 100.00
- `recommended_pathway` (VARCHAR(100), NOT NULL)
- `calculation_breakdown` (JSON, NULLABLE)
- `created_at` (DATETIME, DEFAULT CURRENT_TIMESTAMP)

### 5. `material_reference`
Configurable reference matrix mapping materials to baseline recyclability indices and indicative INR price ranges per kg.
- `id` (INT, PK, AUTO_INCREMENT)
- `material_code` (VARCHAR(30), UNIQUE, NOT NULL)
- `material_name` (VARCHAR(60), NOT NULL)
- `base_recyclability` (DECIMAL(5,2), NOT NULL)
- `default_value_min_per_kg` (DECIMAL(8,2), NOT NULL)
- `default_value_max_per_kg` (DECIMAL(8,2), NOT NULL)
- `standard_pathway` (VARCHAR(100), NOT NULL)
- `is_active` (BOOLEAN, DEFAULT TRUE)
- `updated_at` (DATETIME, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)

### 6. `hotspots`
Persisted cluster centroids generated by geospatial DBSCAN/KMeans algorithms.
- `id` (INT, PK, AUTO_INCREMENT)
- `cluster_identifier` (VARCHAR(50), NOT NULL)
- `centroid_lat` (DECIMAL(10,7), NOT NULL)
- `centroid_lng` (DECIMAL(10,7), NOT NULL)
- `report_count` (INT, NOT NULL)
- `total_quantity_kg` (DECIMAL(10,2), NOT NULL)
- `primary_waste_type` (VARCHAR(50), NOT NULL)
- `severity_score` (DECIMAL(5,2), NOT NULL)
- `generated_at` (DATETIME, DEFAULT CURRENT_TIMESTAMP)

### 7. `forecasts`
Predictive projections generated by Scikit-Learn time-series models.
- `id` (INT, PK, AUTO_INCREMENT)
- `target_metric` (VARCHAR(50), NOT NULL)
- `horizon_label` (VARCHAR(30), NOT NULL)
- `forecast_date` (DATE, NOT NULL)
- `predicted_value` (DECIMAL(10,2), NOT NULL)
- `lower_bound` (DECIMAL(10,2), NOT NULL)
- `upper_bound` (DECIMAL(10,2), NOT NULL)
- `mae_score` (DECIMAL(8,4), NULLABLE)
- `rmse_score` (DECIMAL(8,4), NULLABLE)
- `model_type` (VARCHAR(50), NOT NULL)
- `created_at` (DATETIME, DEFAULT CURRENT_TIMESTAMP)

### 8. `recommendations`
Context-aware decision support rules and operational circular strategies.
- `id` (INT, PK, AUTO_INCREMENT)
- `title` (VARCHAR(100), NOT NULL)
- `category` (VARCHAR(50), NOT NULL)
- `description` (TEXT, NOT NULL)
- `impact_level` (VARCHAR(20), NOT NULL) -- HIGH, MEDIUM, LOW
- `target_audience` (VARCHAR(50), NOT NULL)
- `is_active` (BOOLEAN, DEFAULT TRUE)
- `created_at` (DATETIME, DEFAULT CURRENT_TIMESTAMP)
