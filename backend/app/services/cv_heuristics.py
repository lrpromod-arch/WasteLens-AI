"""
OpenCV Heuristics Module for Waste Condition and Contamination Assessment.

Analyzes physical condition (structural degradation, edge roughness, crumpling)
and contamination (color variance, stain density, foreign residue) directly
from the waste image.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Dict

import cv2
import numpy as np

from backend.app.models.enums import ContaminationLevel

logger = logging.getLogger("wastelense.services.cv_heuristics")


def analyze_condition_and_contamination(image_path: str) -> Dict[str, any]:
    """
    Perform OpenCV image feature extraction to estimate:
      1. condition_grade: 'Clean', 'Moderate', or 'Degraded'
      2. condition_score: 100.0 (Clean), 65.0 (Moderate), 30.0 (Degraded)
      3. contamination_pct: float (0.0 to 100.0)
      4. contamination_level: ContaminationLevel enum ('LOW', 'MEDIUM', 'HIGH')

    Args:
        image_path: Local filesystem path to the image file.

    Returns:
        Dict with keys: condition_grade, condition_score, contamination_pct,
        contamination_level, metrics.
    """
    try:
        # Load image via OpenCV
        img = cv2.imread(image_path)
        if img is None:
            logger.warning(f"Could not load image at {image_path}. Using fallback heuristics.")
            return _fallback_heuristics()

        # Resize for consistent spatial analysis
        h, w = img.shape[:2]
        target_size = (640, 640)
        img_resized = cv2.resize(img, target_size, interpolation=cv2.INTER_AREA)

        # ---------------------------------------------------------------------
        # 1. Condition Analysis (Structural Integrity & Degradation)
        # ---------------------------------------------------------------------
        gray = cv2.cvtColor(img_resized, cv2.COLOR_BGR2GRAY)

        # Canny edge density to measure fragmentation / crumpling
        edges = cv2.Canny(gray, threshold1=50, threshold2=150)
        edge_density = float(np.count_nonzero(edges)) / float(edges.size)

        # Laplacian variance to measure texture roughness / blur / dirt film
        laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

        # Determine condition grade
        # Higher edge density (> 0.12) combined with high laplacian variance (> 800)
        # typically indicates crumpled, crushed, or degraded material.
        if edge_density > 0.14 or laplacian_var > 1200:
            condition_grade = "Degraded"
            condition_score = Decimal("30.00")
        elif edge_density > 0.07 or laplacian_var > 450:
            condition_grade = "Moderate"
            condition_score = Decimal("65.00")
        else:
            condition_grade = "Clean"
            condition_score = Decimal("100.00")

        # ---------------------------------------------------------------------
        # 2. Contamination Analysis (Color Heterogeneity & Stain Detection)
        # ---------------------------------------------------------------------
        hsv = cv2.cvtColor(img_resized, cv2.COLOR_BGR2HSV)
        h_channel = hsv[:, :, 0]
        s_channel = hsv[:, :, 1]
        v_channel = hsv[:, :, 2]

        # Calculate standard deviation of hue and saturation in non-background areas
        # Masks out extremely dark/light pixels
        mask = (v_channel > 30) & (v_channel < 235)
        if np.count_nonzero(mask) > 100:
            h_std = float(np.std(h_channel[mask]))
            s_std = float(np.std(s_channel[mask]))
        else:
            h_std, s_std = 25.0, 30.0

        # Contrast / Staining metric: ratio of dark or high-saturation anomaly patches
        # Stains often appear as dark, high-variance patches
        blur = cv2.GaussianBlur(gray, (21, 21), 0)
        diff = cv2.absdiff(gray, blur)
        stain_ratio = float(np.count_nonzero(diff > 25)) / float(diff.size)

        # Combine into estimated contamination percentage (0% to 100%)
        # Base contamination from stain ratio + hue heterogeneity
        raw_contamination = (stain_ratio * 180.0) + (h_std * 0.45) + (s_std * 0.25)
        contamination_pct = max(0.0, min(85.0, raw_contamination))
        contamination_pct = round(contamination_pct, 2)

        # Map to ContaminationLevel Enum
        if contamination_pct <= 15.0:
            contamination_level = ContaminationLevel.LOW
        elif contamination_pct <= 40.0:
            contamination_level = ContaminationLevel.MEDIUM
        else:
            contamination_level = ContaminationLevel.HIGH

        return {
            "condition_grade": condition_grade,
            "condition_score": condition_score,
            "contamination_pct": Decimal(str(contamination_pct)),
            "contamination_level": contamination_level,
            "metrics": {
                "edge_density": round(edge_density, 4),
                "laplacian_var": round(laplacian_var, 2),
                "stain_ratio": round(stain_ratio, 4),
                "hue_std": round(h_std, 2),
            },
        }

    except Exception as e:
        logger.error(f"Error during OpenCV heuristics: {e}. Falling back to default.")
        return _fallback_heuristics()


def _fallback_heuristics() -> Dict[str, any]:
    """Default baseline heuristics if OpenCV fails."""
    return {
        "condition_grade": "Clean",
        "condition_score": Decimal("100.00"),
        "contamination_pct": Decimal("5.00"),
        "contamination_level": ContaminationLevel.LOW,
        "metrics": {"fallback": True},
    }
