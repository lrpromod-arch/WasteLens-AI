"""
WasteLense0.1 — YOLOv8 Fine-Tuning Script.

Fine-tunes YOLOv8 on annotated waste datasets (TACO, TrashNet, or Roboflow)
for the 9 canonical waste classes:
  0: PET plastic
  1: HDPE plastic
  2: paper
  3: cardboard
  4: glass
  5: metal
  6: organic
  7: e-waste
  8: other

Usage:
  python ml/scripts/train_yolo.py --data data/datasets/waste_yolo/data.yaml --epochs 50 --batch 16 --imgsz 640
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

# Add project root to path
ROOT_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT_DIR))


def parse_args():
    parser = argparse.ArgumentParser(description="Fine-tune YOLOv8 for WasteLense0.1 9-Class Waste Classification")
    parser.add_argument(
        "--data",
        type=str,
        default="data/datasets/waste_yolo/data.yaml",
        help="Path to data.yaml dataset descriptor",
    )
    parser.add_argument(
        "--model",
        type=str,
        default="yolov8n.pt",
        help="Base model checkpoint (yolov8n.pt, yolov8s.pt, etc.)",
    )
    parser.add_argument(
        "--epochs",
        type=int,
        default=50,
        help="Number of training epochs",
    )
    parser.add_argument(
        "--batch",
        type=int,
        default=16,
        help="Batch size",
    )
    parser.add_argument(
        "--imgsz",
        type=int,
        default=640,
        help="Input image resolution",
    )
    parser.add_argument(
        "--project",
        type=str,
        default="runs/detect",
        help="Output project directory for training logs",
    )
    parser.add_argument(
        "--name",
        type=str,
        default="wastelense_yolov8",
        help="Experiment run name",
    )
    return parser.parse_args()


def train():
    args = parse_args()
    print("=" * 70)
    print("  WasteLense0.1 — YOLOv8 Fine-Tuning Pipeline")
    print("=" * 70)
    print(f"Base Model Checkpoint : {args.model}")
    print(f"Dataset Descriptor    : {args.data}")
    print(f"Epochs                : {args.epochs}")
    print(f"Batch Size            : {args.batch}")
    print(f"Image Resolution      : {args.imgsz}")
    print("-" * 70)

    # Check if dataset yaml exists
    data_path = Path(args.data)
    if not data_path.exists():
        print(f"[!] Warning: Dataset config '{args.data}' not found.")
        print("    Please follow instructions in 'docs/dataset_guide.md' to download")
        print("    and prepare TACO, TrashNet, or Roboflow waste datasets.")
        print("-" * 70)
        return False

    try:
        from ultralytics import YOLO

        print("[1/3] Initializing YOLO model...")
        model = YOLO(args.model)

        print(f"[2/3] Starting training on {args.data}...")
        _ = model.train(
            data=str(data_path),
            epochs=args.epochs,
            batch=args.batch,
            imgsz=args.imgsz,
            project=args.project,
            name=args.name,
            save=True,
            plots=True,
            device="cpu",  # Defaults to CPU or automatically picks CUDA if available
        )

        print("[3/3] Exporting best model checkpoint...")
        best_run_weight = Path(args.project) / args.name / "weights" / "best.pt"
        target_model_dir = Path("ml/models")
        target_model_dir.mkdir(parents=True, exist_ok=True)
        target_best = target_model_dir / "best.pt"

        if best_run_weight.exists():
            shutil.copy(best_run_weight, target_best)
            print(f" -> Best fine-tuned weights saved to: {target_best}")
        else:
            print(f" -> Training finished. Check outputs under {args.project}/{args.name}")

        print("=" * 70)
        print("  Training Completed Successfully!")
        print("=" * 70)
        return True

    except ImportError:
        print("[!] Error: 'ultralytics' library is not installed.")
        print("    Install via: pip install ultralytics")
        return False
    except Exception as e:
        print(f"[!] Training error: {e}", file=sys.stderr)
        return False


if __name__ == "__main__":
    success = train()
    sys.exit(0 if success else 1)
