"""
YOLOv8 Deep Learning Vision & Waste Classification Service (Module M2).

Loads YOLO model once at application startup (singleton pattern).
Supports fine-tuned custom weights (best.pt) with automatic fallback
to pretrained YOLOv8 (yolov8n.pt) and class-mapping heuristic.
"""

from __future__ import annotations

import logging
import os
import tempfile
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional

# Ensure Ultralytics stores its runtime config in a writable temp directory
os.environ.setdefault(
    "YOLO_CONFIG_DIR",
    str(Path(tempfile.gettempdir()) / "wastelense_ultralytics"),
)

logger = logging.getLogger("wastelense.services.vision")

# Canonical 9 waste classes for WasteLense0.1
TARGET_CLASSES = [
    "PET plastic",
    "HDPE plastic",
    "paper",
    "cardboard",
    "glass",
    "metal",
    "organic",
    "e-waste",
    "other",
]

# Mapping from COCO 80 classes to WasteLense0.1 9 classes (for pretrained fallback)
COCO_TO_WASTE_MAP = {
    "bottle": "PET plastic",
    "cup": "HDPE plastic",
    "bowl": "HDPE plastic",
    "book": "paper",
    "box": "cardboard",
    "suitcase": "cardboard",
    "handbag": "cardboard",
    "backpack": "cardboard",
    "wine glass": "glass",
    "fork": "metal",
    "knife": "metal",
    "spoon": "metal",
    "banana": "organic",
    "apple": "organic",
    "sandwich": "organic",
    "orange": "organic",
    "broccoli": "organic",
    "carrot": "organic",
    "hot dog": "organic",
    "pizza": "organic",
    "donut": "organic",
    "cake": "organic",
    "cell phone": "e-waste",
    "laptop": "e-waste",
    "mouse": "e-waste",
    "remote": "e-waste",
    "keyboard": "e-waste",
    "microwave": "e-waste",
    "oven": "e-waste",
    "toaster": "e-waste",
    "tv": "e-waste",
}


class YOLODetector:
    """
    Singleton YOLO detector for real-time waste classification.
    Loaded once at app startup and shared across all request threads.
    """

    def __init__(self):
        self.model = None
        self.is_custom_model = False
        self.model_version = "yolov8n-fallback"
        self._initialized = False

    def load_model(self, custom_weights_path: Optional[str] = None):
        """
        Load fine-tuned custom model if present, or pretrained YOLOv8.
        """
        if self._initialized:
            return

        # Check for custom fine-tuned model first
        weights_candidate = custom_weights_path or "ml/models/best.pt"
        if os.path.isfile(weights_candidate):
            try:
                from ultralytics import YOLO

                logger.info(f"Loading custom fine-tuned YOLO model from {weights_candidate}...")
                self.model = YOLO(weights_candidate)
                self.is_custom_model = True
                self.model_version = "yolov8-custom-waste-v1"
                self._initialized = True
                logger.info("Custom YOLO model loaded successfully.")
                return
            except Exception as e:
                logger.warning(f"Could not load custom model {weights_candidate}: {e}")

        # Fallback to pretrained YOLOv8n
        try:
            from ultralytics import YOLO

            logger.info("Loading pretrained YOLOv8n fallback model...")
            self.model = YOLO("yolov8n.pt")
            self.is_custom_model = False
            self.model_version = "yolov8n-coco-mapped"
            self._initialized = True
            logger.info("Pretrained YOLOv8n model ready.")
        except Exception as e:
            logger.warning(
                f"Ultralytics YOLO not available or failed to load: {e}. " "Operating in lightweight heuristic CV mode."
            )
            self.model = None
            self.model_version = "cv-heuristic-fallback"
            self._initialized = True

    def detect(self, image_path: str, conf_threshold: float = 0.25) -> Dict[str, Any]:
        """
        Run inference on an image and return primary waste class,
        confidence, and bounding boxes.
        """
        if not self._initialized:
            self.load_model()

        if self.model is not None:
            try:
                results = self.model(image_path, conf=conf_threshold, verbose=False)
                return self._parse_yolo_results(results[0])
            except Exception as e:
                logger.error(f"Error during YOLO inference: {e}. Using CV fallback.")

        # Fallback if YOLO model is not active
        return self._heuristic_detection(image_path)

    def _parse_yolo_results(self, result) -> Dict[str, Any]:
        """Convert Ultralytics YOLO Results object into structured output."""
        boxes = result.boxes
        if len(boxes) == 0:
            # No object detected above threshold
            return {
                "material_type": "other",
                "confidence": Decimal("0.5000"),
                "bounding_boxes": [],
                "model_version": self.model_version,
            }

        parsed_boxes = []
        class_counts: Dict[str, List[float]] = {}

        for box in boxes:
            cls_idx = int(box.cls[0].item())
            raw_label = result.names.get(cls_idx, "unknown").lower()
            conf = float(box.conf[0].item())
            xyxy = [round(float(coord), 1) for coord in box.xyxy[0].tolist()]

            # Map class name
            if self.is_custom_model:
                mapped_label = raw_label
            else:
                mapped_label = COCO_TO_WASTE_MAP.get(raw_label, "other")

            parsed_boxes.append(
                {
                    "box": xyxy,
                    "label": mapped_label,
                    "raw_label": raw_label,
                    "confidence": round(conf, 4),
                }
            )

            if mapped_label not in class_counts:
                class_counts[mapped_label] = []
            class_counts[mapped_label].append(conf)

        # Primary class is the one with highest max confidence
        primary_material = max(class_counts.keys(), key=lambda k: max(class_counts[k]))
        highest_conf = max(class_counts[primary_material])

        return {
            "material_type": primary_material,
            "confidence": Decimal(str(round(highest_conf, 4))),
            "bounding_boxes": parsed_boxes,
            "model_version": self.model_version,
        }

    def _heuristic_detection(self, image_path: str) -> Dict[str, Any]:
        """Lightweight OpenCV color-heuristic detection if deep learning model is offline."""
        import cv2
        import numpy as np

        img = cv2.imread(image_path)
        if img is None:
            return {
                "material_type": "other",
                "confidence": Decimal("0.5500"),
                "bounding_boxes": [],
                "model_version": "heuristic-default",
            }

        # Analyze dominant color in HSV
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        h_mean = np.mean(hsv[:, :, 0])
        s_mean = np.mean(hsv[:, :, 1])
        v_mean = np.mean(hsv[:, :, 2])

        # Simple classification heuristics based on visual features:
        # High saturation brown/orange/yellow -> cardboard/organic
        # Low saturation, high brightness -> paper/PET
        # Green/red/yellow -> organic
        if s_mean < 45 and v_mean > 160:
            guessed_class = "paper"
            conf = 0.82
        elif 10 < h_mean < 30 and s_mean > 70:
            guessed_class = "cardboard"
            conf = 0.85
        elif 35 < h_mean < 85 and s_mean > 50:
            guessed_class = "organic"
            conf = 0.80
        elif s_mean < 60 and 80 < v_mean < 210:
            guessed_class = "PET plastic"
            conf = 0.78
        else:
            guessed_class = "other"
            conf = 0.65

        h, w = img.shape[:2]
        return {
            "material_type": guessed_class,
            "confidence": Decimal(str(round(conf, 4))),
            "bounding_boxes": [
                {
                    "box": [int(w * 0.1), int(h * 0.1), int(w * 0.9), int(h * 0.9)],
                    "label": guessed_class,
                    "confidence": conf,
                }
            ],
            "model_version": "cv-heuristic-fallback",
        }


# Global singleton instance
yolo_detector = YOLODetector()


def get_yolo_detector() -> YOLODetector:
    """Return the global singleton YOLODetector instance."""
    return yolo_detector
