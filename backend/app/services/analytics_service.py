"""
Module M4 Spatial & Trend Analytics Service.

Provides:
  1. Executive KPI summary for dashboard cards.
  2. Spatial hotspot clustering using Scikit-Learn DBSCAN on coordinates.
  3. Waste composition and historical time-series trends using Pandas.
"""

from __future__ import annotations

import logging
from collections import Counter
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any, Dict, List

import numpy as np
import pandas as pd
from sklearn.cluster import DBSCAN
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from backend.app.models.enums import RecoverabilityLevel
from backend.app.models.models import Detection, Hotspot, RecoveryAssessment, WasteReport

logger = logging.getLogger("wastelense.services.analytics")


def get_summary(db: Session) -> Dict[str, Any]:
    """Calculate aggregate KPI metrics for dashboard summary cards."""
    total_reports = db.query(WasteReport).count()
    if total_reports == 0:
        return {
            "total_reports": 0,
            "total_quantity_kg": 0.0,
            "recyclable_share_pct": 0.0,
            "average_circularity_score": 0.0,
            "active_hotspots_count": 0,
            "top_material": "None",
            "total_reference_value_min_inr": 0.0,
            "total_reference_value_max_inr": 0.0,
        }

    # Total quantity
    total_qty = db.query(func.sum(WasteReport.quantity_kg)).scalar() or Decimal("0.00")

    # Average circularity and value sums
    assessment_stats = (
        db.query(
            func.avg(RecoveryAssessment.circularity_score).label("avg_score"),
            func.sum(RecoveryAssessment.reference_value_min).label("sum_min_val"),
            func.sum(RecoveryAssessment.reference_value_max).label("sum_max_val"),
        )
        .first()
    )

    avg_circularity = float(assessment_stats.avg_score or 0.0)
    sum_val_min = float(assessment_stats.sum_min_val or 0.0)
    sum_val_max = float(assessment_stats.sum_max_val or 0.0)

    # Recyclable share (% HIGH or MEDIUM recoverability)
    recyclable_count = (
        db.query(RecoveryAssessment)
        .filter(
            RecoveryAssessment.recoverability_level.in_(
                [RecoverabilityLevel.HIGH, RecoverabilityLevel.MEDIUM]
            )
        )
        .count()
    )
    recyclable_share = (recyclable_count / total_reports) * 100.0

    # Top material
    top_mat_row = (
        db.query(Detection.material_type, func.count(Detection.id).label("cnt"))
        .group_by(Detection.material_type)
        .order_by(func.count(Detection.id).desc())
        .first()
    )
    top_material = top_mat_row[0] if top_mat_row else "Other"

    # Hotspot count
    hotspots_count = db.query(Hotspot).count()
    if hotspots_count == 0:
        # If not yet clustered, detect on the fly
        hotspots_res = detect_hotspots(db)
        hotspots_count = hotspots_res["total_clusters"]

    return {
        "total_reports": total_reports,
        "total_quantity_kg": round(float(total_qty), 1),
        "recyclable_share_pct": round(recyclable_share, 1),
        "average_circularity_score": round(avg_circularity, 1),
        "active_hotspots_count": hotspots_count,
        "top_material": top_material,
        "total_reference_value_min_inr": round(sum_val_min, 2),
        "total_reference_value_max_inr": round(sum_val_max, 2),
    }


def detect_hotspots(
    db: Session,
    *,
    eps: float = 0.015,
    min_samples: int = 3,
    persist: bool = True,
) -> Dict[str, Any]:
    """
    Run Scikit-learn DBSCAN clustering on collection coordinates to detect
    waste hotspots.
    """
    reports = (
        db.query(WasteReport)
        .options(
            joinedload(WasteReport.detection),
            joinedload(WasteReport.recovery_assessment),
        )
        .all()
    )

    if len(reports) < min_samples:
        return {"total_clusters": 0, "noise_points_count": 0, "hotspots": []}

    coords = np.array([[float(r.latitude), float(r.longitude)] for r in reports])

    # Run DBSCAN
    clustering = DBSCAN(eps=eps, min_samples=min_samples).fit(coords)
    labels = clustering.labels_

    unique_labels = set(labels)
    clusters: List[Dict[str, Any]] = []
    noise_count = int(np.sum(labels == -1))

    now = datetime.now()

    # Clear previous hotspots if persisting fresh results
    if persist:
        db.query(Hotspot).delete()

    for k in unique_labels:
        if k == -1:
            continue  # Skip noise

        cluster_indices = np.where(labels == k)[0]
        cluster_reports = [reports[idx] for idx in cluster_indices]
        cluster_coords = coords[cluster_indices]

        # Centroid
        centroid_lat = float(np.mean(cluster_coords[:, 0]))
        centroid_lng = float(np.mean(cluster_coords[:, 1]))

        # Quantity and Materials
        total_kg = sum(float(r.quantity_kg) for r in cluster_reports)
        materials = [
            r.detection.material_type for r in cluster_reports if r.detection
        ]
        top_mat = (
            Counter(materials).most_common(1)[0][0] if materials else "Mixed waste"
        )

        # Approximate radius in meters (1 deg lat ~= 111,000 meters)
        distances_deg = np.linalg.norm(
            cluster_coords - np.array([centroid_lat, centroid_lng]), axis=1
        )
        max_dist_deg = float(np.max(distances_deg)) if len(distances_deg) > 0 else 0.0
        radius_m = round(max_dist_deg * 111000.0, 1)

        # Severity score (scale 0 - 100)
        severity = min(
            100.0,
            round((total_kg * 0.25) + (len(cluster_reports) * 1.8), 1),
        )

        cluster_id = f"CLUSTER_{k + 1:02d}"

        hotspot_item = {
            "cluster_identifier": cluster_id,
            "centroid_lat": round(centroid_lat, 7),
            "centroid_lng": round(centroid_lng, 7),
            "report_count": len(cluster_reports),
            "total_quantity_kg": round(total_kg, 2),
            "primary_waste_type": top_mat,
            "severity_score": severity,
            "radius_meters": radius_m,
            "generated_at": now,
        }

        if persist:
            db_hotspot = Hotspot(
                cluster_identifier=cluster_id,
                centroid_lat=Decimal(str(round(centroid_lat, 7))),
                centroid_lng=Decimal(str(round(centroid_lng, 7))),
                report_count=len(cluster_reports),
                total_quantity_kg=Decimal(str(round(total_kg, 2))),
                primary_waste_type=top_mat,
                severity_score=Decimal(str(severity)),
                radius_meters=Decimal(str(radius_m)),
                generated_at=now,
            )
            db.add(db_hotspot)

        clusters.append(hotspot_item)

    if persist:
        db.commit()

    # Sort hotspots by severity descending
    clusters.sort(key=lambda x: x["severity_score"], reverse=True)

    return {
        "total_clusters": len(clusters),
        "noise_points_count": noise_count,
        "hotspots": clusters,
    }


def get_trends(db: Session, *, days: int = 30) -> Dict[str, Any]:
    """
    Extract temporal volume trends and waste composition distributions
    over the selected timeframe using Pandas.
    """
    cutoff = datetime.now() - timedelta(days=days)
    reports = (
        db.query(WasteReport)
        .options(
            joinedload(WasteReport.detection),
            joinedload(WasteReport.recovery_assessment),
        )
        .filter(WasteReport.recorded_at >= cutoff)
        .all()
    )

    if not reports:
        # Fallback to all reports if timeframe is too narrow
        reports = (
            db.query(WasteReport)
            .options(
                joinedload(WasteReport.detection),
                joinedload(WasteReport.recovery_assessment),
            )
            .order_by(WasteReport.recorded_at.desc())
            .limit(200)
            .all()
        )

    if not reports:
        return {"timeframe_days": days, "timeline": [], "composition": []}

    # Build DataFrame
    data = []
    for r in reports:
        mat = r.detection.material_type if r.detection else "Other"
        circ = float(r.recovery_assessment.circularity_score) if r.recovery_assessment else 50.0
        data.append({
            "date": r.recorded_at.strftime("%Y-%m-%d"),
            "quantity_kg": float(r.quantity_kg),
            "material": mat,
            "circularity": circ,
        })

    df = pd.DataFrame(data)

    # 1. Timeline aggregation (daily)
    daily = (
        df.groupby("date")
        .agg(
            quantity_kg=("quantity_kg", "sum"),
            report_count=("quantity_kg", "count"),
            avg_circularity=("circularity", "mean"),
        )
        .reset_index()
        .sort_values("date")
    )

    timeline = [
        {
            "date": row["date"],
            "quantity_kg": round(float(row["quantity_kg"]), 2),
            "report_count": int(row["report_count"]),
            "avg_circularity": round(float(row["avg_circularity"]), 1),
        }
        for _, row in daily.iterrows()
    ]

    # 2. Composition distribution
    comp = (
        df.groupby("material")
        .agg(
            report_count=("quantity_kg", "count"),
            total_quantity_kg=("quantity_kg", "sum"),
        )
        .reset_index()
    )
    total_vol = comp["total_quantity_kg"].sum()
    comp["share_pct"] = (comp["total_quantity_kg"] / total_vol) * 100.0 if total_vol > 0 else 0.0
    comp = comp.sort_values("total_quantity_kg", ascending=False)

    composition = [
        {
            "material": row["material"],
            "report_count": int(row["report_count"]),
            "total_quantity_kg": round(float(row["total_quantity_kg"]), 2),
            "share_pct": round(float(row["share_pct"]), 1),
        }
        for _, row in comp.iterrows()
    ]

    return {
        "timeframe_days": days,
        "timeline": timeline,
        "composition": composition,
    }
