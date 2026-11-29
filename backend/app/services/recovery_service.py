"""
Circularity and Economic Recovery Assessment Service (Module M3).

Computes:
  1. Circularity Score (0-100) via deterministic multi-factor formula.
  2. Recoverability level (HIGH, MEDIUM, LOW).
  3. Reference value range in INR (₹) from MySQL material_reference table.
  4. Recommended circular recovery pathway.

NOTE: All INR prices are illustrative reference benchmarks for decision
support and academic demonstration, not guaranteed market transactions.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Any, Dict

from sqlalchemy.orm import Session

from backend.app.models.enums import RecoverabilityLevel
from backend.app.models.models import MaterialReference

logger = logging.getLogger("wastelense.services.recovery")

# Weights for Circularity Score formula:
# Score = W_RECYCLABILITY * base + W_PURITY * (100 - contam) + W_CONDITION * cond
W_RECYCLABILITY = Decimal("0.40")
W_PURITY = Decimal("0.35")
W_CONDITION = Decimal("0.25")

# Canonical 9 waste classes and their material codes in MySQL
CLASS_TO_CODE = {
    "pet plastic": "PET_PLASTIC",
    "hdpe plastic": "HDPE_PLASTIC",
    "paper": "PAPER",
    "cardboard": "CARDBOARD",
    "glass": "GLASS",
    "metal": "METAL",
    "organic": "ORGANIC",
    "e-waste": "E_WASTE",
    "other": "OTHER",
}


def evaluate_recovery(
    db: Session,
    *,
    material_type: str,
    condition_grade: str,
    condition_score: Decimal,
    contamination_pct: Decimal,
    quantity_kg: float = 1.0,
) -> Dict[str, Any]:
    """
    Evaluate circularity and economic reference value for detected waste.

    Returns dict containing:
      - recoverability_level (RecoverabilityLevel enum)
      - reference_value_min (Decimal)
      - reference_value_max (Decimal)
      - circularity_score (Decimal)
      - recommended_pathway (str)
      - calculation_breakdown (dict)
    """
    # 1. Resolve material reference from database
    mat_code = _resolve_material_code(material_type)
    ref_mat = (
        db.query(MaterialReference)
        .filter(MaterialReference.material_code == mat_code)
        .first()
    )

    if not ref_mat:
        logger.warning(
            f"Material code '{mat_code}' not found in DB. Falling back to default values."
        )
        base_recyclability = Decimal("50.00")
        min_per_kg = Decimal("2.00")
        max_per_kg = Decimal("5.00")
        standard_pathway = "Secondary Material Segregation & Sorting Facility"
    else:
        base_recyclability = ref_mat.base_recyclability
        min_per_kg = ref_mat.default_value_min_per_kg
        max_per_kg = ref_mat.default_value_max_per_kg
        standard_pathway = ref_mat.standard_pathway

    # 2. Compute Circularity Score
    purity_pct = max(Decimal("0.00"), Decimal("100.00") - contamination_pct)
    raw_score = (
        (W_RECYCLABILITY * base_recyclability)
        + (W_PURITY * purity_pct)
        + (W_CONDITION * condition_score)
    )
    # Clamp score between 5.0 and 99.0
    circularity_score = max(Decimal("5.00"), min(Decimal("99.00"), round(raw_score, 2)))

    # 3. Classify Recoverability Level
    if contamination_pct >= Decimal("60.00") or circularity_score < Decimal("45.00"):
        recoverability_level = RecoverabilityLevel.LOW
    elif circularity_score >= Decimal("70.00"):
        recoverability_level = RecoverabilityLevel.HIGH
    else:
        recoverability_level = RecoverabilityLevel.MEDIUM

    # 4. Compute Indicative Reference Economic Value in INR (₹)
    quality_factor = circularity_score / Decimal("100.00")
    qty = Decimal(str(round(quantity_kg, 2)))
    ref_value_min = round(qty * min_per_kg * quality_factor, 2)
    ref_value_max = round(qty * max_per_kg * quality_factor, 2)

    # 5. Tailor Recommended Pathway based on contamination and condition
    if contamination_pct > Decimal("55.00") or (condition_grade == "Degraded" and circularity_score < Decimal("40.00")):
        recommended_pathway = "Refuse Derived Fuel (RDF) / Waste-to-Energy Facility"
    else:
        recommended_pathway = standard_pathway

    breakdown = {
        "material_code": mat_code,
        "material_name": ref_mat.material_name if ref_mat else material_type,
        "base_recyclability": float(base_recyclability),
        "contamination_pct": float(contamination_pct),
        "condition_grade": condition_grade,
        "condition_score": float(condition_score),
        "quality_factor": float(round(quality_factor, 4)),
        "rate_range_per_kg_inr": [float(min_per_kg), float(max_per_kg)],
        "formula": (
            f"Circularity = {W_RECYCLABILITY} * {base_recyclability} "
            f"+ {W_PURITY} * ({100 - float(contamination_pct):.1f}) "
            f"+ {W_CONDITION} * {condition_score}"
        ),
        "value_disclaimer": "Reference value for decision support; not an open market guarantee.",
    }

    return {
        "recoverability_level": recoverability_level,
        "reference_value_min": ref_value_min,
        "reference_value_max": ref_value_max,
        "circularity_score": circularity_score,
        "recommended_pathway": recommended_pathway,
        "calculation_breakdown": breakdown,
    }


def _resolve_material_code(material_name: str) -> str:
    """Map detected material label to canonical database material_code."""
    cleaned = material_name.strip().lower()
    for key, code in CLASS_TO_CODE.items():
        if key in cleaned:
            return code
    return "OTHER"
