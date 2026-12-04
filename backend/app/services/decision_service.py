"""
Module M6 Decision Support & What-If Simulation Service.

Provides:
  1. What-If scenario simulator: models the economic, material, and
     landfill diversion impacts of policy or segregation rate changes.
  2. Context-aware circular economy policy recommendations.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session, joinedload

from backend.app.models.enums import RecoverabilityLevel
from backend.app.models.models import Recommendation, WasteReport

logger = logging.getLogger("wastelense.services.decision")


def simulate_whatif(
    db: Session,
    *,
    segregation_improvement_pct: float = 20.0,
    timeframe_days: int = 30,
) -> Dict[str, Any]:
    """
    Simulate the institutional impact of improved waste source-segregation.
    (e.g., 'If segregation improves by 20%, recoverable value changes by ₹X
    and landfill diversion increases by Y%').
    """
    cutoff = datetime.now() - timedelta(days=timeframe_days)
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
        # Fallback to recent sample if timeframe is narrow
        reports = (
            db.query(WasteReport)
            .options(
                joinedload(WasteReport.detection),
                joinedload(WasteReport.recovery_assessment),
            )
            .limit(100)
            .all()
        )

    # 1. Baseline Calculations
    total_volume_kg = sum(float(r.quantity_kg) for r in reports) if reports else 1000.0
    total_reports_count = len(reports) if reports else 50

    # Categorize items currently recovered vs lost to disposal
    recovered_reports = [
        r
        for r in reports
        if r.recovery_assessment
        and r.recovery_assessment.recoverability_level in [RecoverabilityLevel.HIGH, RecoverabilityLevel.MEDIUM]
    ]

    base_segregated_kg = (
        sum(float(r.quantity_kg) for r in recovered_reports) if recovered_reports else (total_volume_kg * 0.65)
    )
    base_val_min = (
        sum(float(r.recovery_assessment.reference_value_min) for r in reports if r.recovery_assessment)
        if reports
        else 12500.0
    )
    base_val_max = (
        sum(float(r.recovery_assessment.reference_value_max) for r in reports if r.recovery_assessment)
        if reports
        else 24000.0
    )
    base_avg_circ = (
        sum(float(r.recovery_assessment.circularity_score) for r in reports if r.recovery_assessment)
        / total_reports_count
        if total_reports_count > 0 and reports
        else 72.0
    )

    base_diversion_pct = (base_segregated_kg / total_volume_kg * 100.0) if total_volume_kg > 0 else 65.0
    unsegregated_kg = max(0.0, total_volume_kg - base_segregated_kg)

    # 2. Simulated Outcome
    # Proportion of currently unsegregated waste that gets successfully sorted
    improvement_ratio = min(1.0, segregation_improvement_pct / 100.0)
    additional_diverted_kg = unsegregated_kg * improvement_ratio

    sim_segregated_kg = base_segregated_kg + additional_diverted_kg
    if total_volume_kg > 0:
        raw_sim_diversion_pct = (sim_segregated_kg / total_volume_kg) * 100.0
        diversion_cap = max(base_diversion_pct, 98.5)
        sim_diversion_pct = min(diversion_cap, raw_sim_diversion_pct)
    else:
        sim_diversion_pct = 85.0

    # Average value per kg across recovered streams in baseline
    avg_rate_min = (base_val_min / base_segregated_kg) if base_segregated_kg > 0 else 15.0
    avg_rate_max = (base_val_max / base_segregated_kg) if base_segregated_kg > 0 else 28.0

    # Uplift in value from newly recovered volume (assuming moderate contamination discount of 0.85)
    value_gain_min = additional_diverted_kg * avg_rate_min * 0.85
    value_gain_max = additional_diverted_kg * avg_rate_max * 0.85

    sim_val_min = base_val_min + value_gain_min
    sim_val_max = base_val_max + value_gain_max

    # Circularity uplift
    circ_gain = max(0.0, min(22.0, (sim_diversion_pct - base_diversion_pct) * 0.45))
    sim_avg_circ = min(96.0, base_avg_circ + circ_gain)

    policy_summary = (
        f"A {segregation_improvement_pct:.0f}% improvement in source segregation over "
        f"{timeframe_days} days diverts an additional {additional_diverted_kg:.1f} kg from landfill, "
        f"increasing recoverable resource value by an estimated INR {value_gain_min:,.2f} – {value_gain_max:,.2f}."
    )

    return {
        "segregation_improvement_pct": segregation_improvement_pct,
        "timeframe_days": timeframe_days,
        "baseline": {
            "segregated_volume_kg": round(base_segregated_kg, 1),
            "recoverable_value_min_inr": round(base_val_min, 2),
            "recoverable_value_max_inr": round(base_val_max, 2),
            "landfill_diversion_pct": round(base_diversion_pct, 1),
            "avg_circularity_score": round(base_avg_circ, 1),
        },
        "simulated": {
            "segregated_volume_kg": round(sim_segregated_kg, 1),
            "recoverable_value_min_inr": round(sim_val_min, 2),
            "recoverable_value_max_inr": round(sim_val_max, 2),
            "landfill_diversion_pct": round(sim_diversion_pct, 1),
            "avg_circularity_score": round(sim_avg_circ, 1),
        },
        "delta": {
            "volume_gain_kg": round(additional_diverted_kg, 1),
            "value_gain_min_inr": round(value_gain_min, 2),
            "value_gain_max_inr": round(value_gain_max, 2),
            "diversion_gain_pct": round(sim_diversion_pct - base_diversion_pct, 1),
            "circularity_gain": round(circ_gain, 1),
        },
        "policy_summary": policy_summary,
    }


def list_recommendations(
    db: Session,
    *,
    category: Optional[str] = None,
    active_only: bool = True,
) -> List[Recommendation]:
    """Retrieve decision support recommendations."""
    query = db.query(Recommendation)
    if active_only:
        query = query.filter(Recommendation.is_active.is_(True))
    if category:
        query = query.filter(Recommendation.category == category.upper())
    return query.order_by(Recommendation.id.asc()).all()
