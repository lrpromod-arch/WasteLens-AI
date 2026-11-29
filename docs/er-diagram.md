# WasteLense0.1 — Database Entity Relationship (ER) Diagram

**Database Name:** `wastelense0_1`  
**Engine:** MySQL 8.0 (InnoDB)  
**ORM:** SQLAlchemy 2.0  
**Migration Manager:** Alembic

---

## 1. Complete Mermaid ER Diagram

```mermaid
erDiagram
    USERS ||--o{ WASTE_REPORTS : "submits (1:N)"
    WASTE_REPORTS ||--|| DETECTIONS : "processed_by (1:1)"
    WASTE_REPORTS ||--|| RECOVERY_ASSESSMENTS : "evaluated_into (1:1)"
    MATERIAL_REFERENCE ||--o{ DETECTIONS : "references"
    HOTSPOTS ||--o{ WASTE_REPORTS : "clusters"
    FORECASTS ||--o{ RECOMMENDATIONS : "informs"

    USERS {
        int id PK
        string username UK
        string email UK
        string hashed_password
        string full_name
        string role
        boolean is_active
        datetime created_at
        datetime updated_at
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
        enum status
        text notes
        datetime created_at
        datetime updated_at
    }

    DETECTIONS {
        int id PK
        int report_id FK,UK
        string material_type
        decimal confidence
        string condition_grade
        enum contamination_level
        decimal contamination_pct
        json bounding_boxes
        string model_version
        datetime created_at
        datetime updated_at
    }

    RECOVERY_ASSESSMENTS {
        int id PK
        int report_id FK,UK
        enum recoverability_level
        decimal reference_value_min
        decimal reference_value_max
        decimal circularity_score
        string recommended_pathway
        json calculation_breakdown
        datetime created_at
        datetime updated_at
    }

    MATERIAL_REFERENCE {
        int id PK
        string material_code UK
        string material_name
        enum recyclability_level
        decimal base_recyclability
        decimal default_value_min_per_kg
        decimal default_value_max_per_kg
        string standard_pathway
        text description
        boolean is_active
        datetime created_at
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
        decimal radius_meters
        datetime generated_at
        datetime created_at
        datetime updated_at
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
        datetime updated_at
    }

    RECOMMENDATIONS {
        int id PK
        string title
        string category
        text description
        enum impact_level
        string target_audience
        boolean is_active
        datetime created_at
        datetime updated_at
    }
```

---

## 2. Table Cardinality & Cascade Rules

| Parent Table | Child Table | Foreign Key | Cascade Rule | Cardinality | Purpose |
|---|---|---|---|---|---|
| `users` | `waste_reports` | `waste_reports.user_id` | `ON DELETE SET NULL` | 1 to Many | Preserves historical waste telemetry if a citizen user account is deleted |
| `waste_reports` | `detections` | `detections.report_id` | `ON DELETE CASCADE` | 1 to 1 | Deleting a waste report purges its AI computer vision detection record |
| `waste_reports` | `recovery_assessments` | `recovery_assessments.report_id` | `ON DELETE CASCADE` | 1 to 1 | Deleting a waste report purges its economic circularity assessment |
| `material_reference` | `detections` | Conceptual | Soft Reference | 1 to Many | `detections.material_type` resolves base rates against `material_code` |

---

## 3. Database Indexes

1. **Spatial Indexes**:
   - `waste_reports (latitude, longitude)`: B-Tree composite index for fast spatial bounding box and radius queries.
   - `hotspots (centroid_lat, centroid_lng)`: Composite index for rendering GIS clusters on Leaflet maps.
2. **Temporal Indexes**:
   - `waste_reports (recorded_at)`: Optimizes time-series aggregation, monthly trend extraction, and ML feature sets.
   - `hotspots (generated_at)`: Enables retrieval of the most recent geospatial clustering pass.
   - `forecasts (forecast_date)`: Accelerates timeline rendering on the Admin dashboard.
3. **Lookup & Unique Indexes**:
   - `users (username, email)`
   - `waste_reports (report_uid)`
   - `material_reference (material_code)`
