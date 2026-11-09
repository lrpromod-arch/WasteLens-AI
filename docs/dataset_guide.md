# WasteLense0.1 — Dataset Sourcing & YOLO Training Guide

This guide describes how to acquire, preprocess, and format public waste datasets to train or fine-tune YOLOv8 models for **WasteLense0.1**.

> [!NOTE]
> Raw dataset images and annotations are excluded from version control to prevent repository bloat. Follow the instructions below to download and prepare datasets locally.

---

## 1. Supported Public Datasets

### A. TrashNet Dataset
- **Description:** 2,527 images categorized into 6 classes: glass, paper, cardboard, plastic, metal, and trash.
- **Source:** [GitHub - garythung/trashnet](https://github.com/garythung/trashnet)
- **Conversion:** Convert folder-per-class format to standard YOLO bounding box labels (bounding box encompassing the central item).

### B. TACO (Trash Annotations in Context)
- **Description:** Real-world environmental litter images with segmentation and bounding box annotations in COCO format.
- **Source:** [GitHub - pedropro/TACO](https://github.com/pedropro/TACO)
- **Mapping:** Map TACO subcategories (e.g., Clear plastic bottle, Drink can, Corrugated cardboard) into the WasteLense0.1 9-class standard:
  1. `PET plastic`
  2. `HDPE plastic`
  3. `paper`
  4. `cardboard`
  5. `glass`
  6. `metal`
  7. `organic`
  8. `e-waste`
  9. `other`

### C. Roboflow Waste Management Datasets (Recommended for Rapid Setup)
- **Search terms:** `waste-classification`, `trash-detection`, `recycling-detector` on Roboflow Universe.
- **Export Format:** Select **YOLOv8** format (exports `data.yaml`, `train/`, `val/`, `test/`).

---

## 2. Directory Layout for Training

Store downloaded datasets locally under `data/`:
```
data/
  datasets/
    waste_yolo/
      data.yaml
      train/
        images/
        labels/
      val/
        images/
        labels/
      test/
        images/
        labels/
```

### Example `data.yaml`
```yaml
path: ../data/datasets/waste_yolo
train: train/images
val: val/images
test: test/images

nc: 9
names:
  0: 'PET plastic'
  1: 'HDPE plastic'
  2: 'paper'
  3: 'cardboard'
  4: 'glass'
  5: 'metal'
  6: 'organic'
  7: 'e-waste'
  8: 'other'
```

---

## 3. YOLOv8 Fine-Tuning Execution

Run the provided fine-tuning script in `ml/scripts/train_yolo.py`:
```powershell
python ml/scripts/train_yolo.py --data data/datasets/waste_yolo/data.yaml --epochs 50 --imgsz 640 --batch 16
```

### Pretrained Fallback Mode
Until a custom dataset is downloaded and fine-tuned, WasteLense0.1 automatically boots with a pretrained YOLOv8 model (`yolov8n.pt`) and an intelligent class-mapping heuristic. This ensures the system runs end-to-end out-of-the-box from day one without requiring multi-gigabyte downloads.
