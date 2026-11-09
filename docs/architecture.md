# WasteLense0.1 — System Architecture

**Project Display Name:** WasteLense0.1  
**Subtitle:** Intelligent Waste-to-Value Analytics and Circular Resource Recovery Decision Support System  
**Institution:** Presidency University, Bengaluru (BCA Final-Year Mini Project)

---

## 1. Executive Overview

Traditional municipal and institutional waste management systems operate in silos:
- Collection loggers merely record weights or truck locations.
- Vision classifiers solely tag images with labels like "plastic" or "paper".
- Forecasting models operate independently from physical composition streams.

**WasteLense0.1** bridges this gap by unifying these workflows into a single cohesive decision pipeline:
$$\text{Collect} \longrightarrow \text{Detect} \longrightarrow \text{Assess} \longrightarrow \text{Analyze} \longrightarrow \text{Forecast} \longrightarrow \text{Recommend}$$

```mermaid
flowchart LR
    A["M1: Data Collection<br/>(Image, Geo, Weight)"] --> B["M2: Vision & Detection<br/>(YOLOv8 9-Class)"]
    B --> C["M3: Recovery & Value<br/>(Condition, Contamination, INR Range)"]
    C --> D["M4: Spatial & Trends<br/>(DBSCAN Hotspots, Pandas Agg)"]
    D --> E["M5: Predictive Forecasting<br/>(Scikit-Learn Regression)"]
    E --> F["M6: Decision Support<br/>(What-If Engine & Circular Policies)"]
```

---

## 2. Module Specifications (M1 to M6)

### Module 1 (M1): Data Collection & Ingestion
- **Inputs:** Multipart payload containing raw waste image (`.jpg`, `.png`), quantity in kg (optional default 1.0 kg), geographical coordinates (`latitude`, `longitude`), client timestamp, and optional user identifier.
- **Validation:** File MIME type checking, size cap (10MB), geographical coordinate bounds check (lat -90..90, lng -180..180).
- **Storage:** Persisted locally under `backend/uploads/` with UUID-based filenames and registered in the `waste_reports` MySQL table.

### Module 2 (M2): Vision & Deep Learning Classification
- **Engine:** Ultralytics YOLOv8 architecture (fine-tuned on annotated waste datasets with lightweight pretrained fallback).
- **Classes (9 Target Categories):**
  1. `PET plastic`
  2. `HDPE plastic`
  3. `paper`
  4. `cardboard`
  5. `glass`
  6. `metal`
  7. `organic`
  8. `e-waste`
  9. `other`
- **Output:** Bounding boxes, primary detected category label, detection confidence percentage, and class probability distribution.

### Module 3 (M3): Circularity, Condition & Reference Value Assessment
- **Heuristic & CV Pipeline:**
  - **Condition Analysis:** OpenCV image feature extraction (color homogeneity, edge degradation, texture variance) to categorize waste condition into `Clean`, `Moderate`, or `Severely Degraded`.
  - **Contamination Scoring:** Detection of cross-material signatures, liquid staining, and organic residues resulting in a contamination percentage ($0\% - 100\%$).
- **Circularity Score (0 – 100):**
  A deterministic, auditable multi-factor formula:
  $$\text{Circularity Score} = w_1 \cdot C_{\text{base}} + w_2 \cdot (100 - P_{\text{contamination}}) + w_3 \cdot S_{\text{condition}}$$
  Where:
  - $C_{\text{base}}$: Base recyclability index of the detected material (e.g., PET = 90, Cardboard = 85, E-Waste = 75, Organic = 80 for compost, Other = 20).
  - $P_{\text{contamination}}$: Measured contamination percentage.
  - $S_{\text{condition}}$: Structural integrity score (Clean = 100, Moderate = 65, Degraded = 30).
  - Weights: $w_1 = 0.40, w_2 = 0.35, w_3 = 0.25$.
- **Reference Value Calculation:**
  Evaluated against the configurable `material_reference` table in MySQL.
  - Generates estimated indicative recovery range: $[\text{Value}_{\min}, \text{Value}_{\max}]$ in INR (₹).
  - *Disclaimer:* Labeled strictly as **"Reference Value"** for decision support, not guaranteed open market prices.
- **Recommended Pathway:**
  Automated mapping to designated circular workflows:
  - High Circularity Plastics $\rightarrow$ Dedicated Mechanical Recycling Stream
  - Organic $\rightarrow$ On-campus / Community Aerobic Composting Facility
  - E-Waste $\rightarrow$ Certified WEEE Dismantler & Urban Mining Partner
  - Low Grade / Heavily Contaminated $\rightarrow$ Refuse Derived Fuel (RDF) / Waste-to-Energy

### Module 4 (M4): Spatial & Trend Analytics
- **Spatial Hotspot Clustering:** Unsupervised geospatial clustering using Scikit-Learn **DBSCAN** (Density-Based Spatial Clustering of Applications with Noise) converted via Haversine or projected Euclidean coordinates to detect waste concentration zones across campus/city sectors.
- **Trend Engine:** Pandas & NumPy aggregation calculating daily/weekly material proportions, contamination trajectories, and segregated collection yields.

### Module 5 (M5): Predictive Waste Forecasting
- **Engine:** Scikit-Learn Time-Series Linear/Ridge Regression and Polynomial Feature engineering trained on historical day-of-week, seasonality, and rolling moving averages.
- **Metrics:** Continuous tracking of Mean Absolute Error (MAE) and Root Mean Squared Error (RMSE).
- **Indicators:** Generates forward projections (e.g., "$+12\%$ projected volume for next period").

### Module 6 (M6): Decision Support & What-If Simulation
- **What-If Engine:** Parametric simulator allowing stakeholders to evaluate policy outcomes:
  - Example: "If contamination drops by $20\%$ through source segregation, what is the net uplift in recoverable value (₹) and landfill diversion percentage?"
- **Automated Recommendations:** Actionable rule-based policy cards providing operational directives to facility managers.

---

## 3. Technology Stack Alignment

| Layer | Technology | Rationale |
|---|---|---|
| **IDE** | Visual Studio Code | Project standard editor |
| **Language** | Python 3.11+, JavaScript (ES2022) | Robust ML ecosystem & modern dynamic web client |
| **Backend API** | FastAPI + Uvicorn | High-performance asynchronous REST API with native Pydantic validation |
| **Database** | MySQL 8.0 (Database: `wastelense0_1`) | ACID-compliant relational storage for audit trails & reference matrices |
| **ORM & Migrations** | SQLAlchemy 2.0 + Alembic | Declarative data modeling and version-controlled database schema changes |
| **Computer Vision** | OpenCV (`opencv-python-headless`) | Edge detection, color histograms, morphological contamination heuristics |
| **Deep Learning** | PyTorch + Ultralytics YOLOv8 | Real-time object detection and material categorization |
| **Data & ML** | Pandas, NumPy, Scikit-learn | Geospatial DBSCAN clustering, feature transforms, regression forecasting |
| **Frontend Framework** | React 18 + Vite | Component architecture, responsive client-side routing, fast HMR |
| **Styling** | Tailwind CSS | Modern utility-first responsive styling |
| **Visualizations** | Plotly (`react-plotly.js`) | Circularity score gauges, time-series forecasting, category breakdowns |
| **GIS / Maps** | Leaflet (`react-leaflet`) | Interactive geospatial visualization of collection points and hotspot clusters |
| **Version Control** | Git + GitHub | Conventional commit history and modular branch workflow |

---

## 4. Hardware & Deployment Topology

```mermaid
graph TD
    Client["Client Browser<br/>(React SPA on Port 5173)"]
    FastAPI["FastAPI REST Server<br/>(Port 8000)"]
    YOLO["YOLOv8 Deep Learning Engine<br/>(In-Memory Singleton)"]
    OpenCV["OpenCV Heuristics Processor"]
    MySQL["MySQL Database 8.0<br/>(wastelense0_1 on Port 3306)"]
    Disk["Local Storage<br/>(backend/uploads/)"]

    Client -->|REST API / JSON / Multipart| FastAPI
    FastAPI -->|Inference Call| YOLO
    FastAPI -->|Image Processing| OpenCV
    FastAPI -->|SQLAlchemy ORM| MySQL
    FastAPI -->|Store Uploaded Files| Disk
```
