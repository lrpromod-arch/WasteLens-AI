# WasteLense0.1 ♻️

### Intelligent Waste-to-Value Analytics and Circular Resource Recovery Decision Support System
**BCA Final-Year Mini Project** | **Presidency University, Bengaluru**

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?style=flat&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-18.3+-61DAFB.svg?style=flat&logo=react&logoColor=black)](https://react.dev)
[![PyTorch](https://img.shields.io/badge/PyTorch-2.2+-EE4C2C.svg?style=flat&logo=pytorch&logoColor=white)](https://pytorch.org)
[![YOLOv8](https://img.shields.io/badge/YOLOv8-Ultralytics-00599C.svg?style=flat)](https://ultralytics.com)
[![MySQL](https://img.shields.io/badge/MySQL-8.0-4479A1.svg?style=flat&logo=mysql&logoColor=white)](https://www.mysql.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4+-38B2AC.svg?style=flat&logo=tailwind-css&logoColor=white)](https://tailwindcss.com)

---

## 📌 1. Problem Statement & Motivation

Traditional municipal and institutional waste management systems treat waste classification, collection monitoring, and volume forecasting as disconnected, isolated silos. Loggers record tonnage, vision models label images, and facility managers guess which downstream pathways maximize circularity.

**WasteLense0.1** establishes an end-to-end operational pipeline that connects waste identification directly with economic appraisal and actionable circular recovery decisions:

$$\mathbf{Collect} \longrightarrow \mathbf{Detect} \longrightarrow \mathbf{Assess} \longrightarrow \mathbf{Analyze} \longrightarrow \mathbf{Forecast} \longrightarrow \mathbf{Recommend}$$

1. **Collect:** Captures geo-tagged, timestamped waste imagery and estimated weight from citizens or collection staff.
2. **Detect:** YOLOv8 deep learning vision model classifies materials across 9 distinct recovery categories.
3. **Assess:** OpenCV condition heuristics and a transparent formula determine Circularity Score (0–100), contamination grade, and estimated reference economic value in INR (₹).
4. **Analyze:** Geospatial DBSCAN clustering identifies waste hotspots, while Pandas computes composition and temporal trends.
5. **Forecast:** Scikit-Learn time-series models project future waste generation volumes with rigorous error metrics (MAE/RMSE).
6. **Recommend:** Decision support engine provides operational policy directives and interactive "What-If" simulation for facility administrators.

---

## 🏗️ 2. System Architecture

```mermaid
flowchart TD
    subgraph Client ["Frontend (React + Vite)"]
        ViewA["View A: Citizen / User View<br/>(Upload + Geolocation + Instant AI)"]
        ViewB["View B: AI Analysis View<br/>(Value Range + Gauge + Pathway)"]
        ViewC["View C: Admin Dashboard<br/>(KPIs + Hotspot Map + Forecasts + What-If)"]
    end

    subgraph Server ["Backend (FastAPI REST API)"]
        Router["FastAPI Routers & Middleware"]
        M1["M1: Data Collection & Ingestion"]
        M2["M2: YOLOv8 Material Detection"]
        M3["M3: Circularity & Value Assessment"]
        M4["M4: Spatial DBSCAN & Pandas Trends"]
        M5["M5: Scikit-Learn Waste Forecasting"]
        M6["M6: Decision Support & What-If Engine"]
    end

    subgraph Persistence ["Data & Storage Layer"]
        DB[("MySQL Database: wastelense0_1")]
        Uploads[("Image Storage: uploads/")]
        Weights[("Model Weights: yolov8n / best.pt")]
    end

    ViewA -->|Image + Geo| Router
    ViewB -->|Fetch Analysis| Router
    ViewC -->|Fetch KPIs, Hotspots, Projections| Router

    Router --> M1
    M1 --> M2 --> M3
    M1 --> Uploads
    Router --> M4
    Router --> M5
    Router --> M6

    M2 --> Weights
    M1 & M2 & M3 & M4 & M5 & M6 <--> DB
```

---

## 🛠️ 3. Fixed Tech Stack

| Domain | Technology |
|---|---|
| **IDE** | Visual Studio Code |
| **Languages** | Python 3.11+ (Backend, ML), JavaScript ES2022 (Frontend) |
| **Backend REST API** | FastAPI, Uvicorn, Pydantic v2 |
| **Database & ORM** | MySQL 8.0 (DB: `wastelense0_1`), SQLAlchemy 2.0, Alembic |
| **Deep Learning** | PyTorch, Ultralytics YOLOv8 (In-Memory Singleton) |
| **Computer Vision** | OpenCV (`opencv-python-headless`) |
| **Machine Learning & Data** | Scikit-learn, Pandas, NumPy, Joblib |
| **Frontend UI** | React 18, Vite, Tailwind CSS, Lucide Icons, React Router |
| **Visualizations** | Plotly (`react-plotly.js`), Plotly.js |
| **Maps & GIS** | Leaflet via `react-leaflet` |
| **Version Control** | Git + GitHub |

---

## 📂 4. Repository Structure

```
wastelense0.1/
├── backend/                  # FastAPI REST application
│   ├── app/
│   │   ├── api/              # API route controllers & v1 endpoints
│   │   ├── core/             # Configuration, settings, DB engine
│   │   ├── models/           # SQLAlchemy ORM models
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── services/         # Business logic for M1-M6 modules
│   │   └── main.py           # FastAPI entrypoint & lifecycle hooks
│   ├── tests/                # Pytest automated test suite
│   ├── alembic/              # Alembic database migration scripts
│   └── requirements.txt      # Pinned Python dependencies
├── frontend/                 # React single-page application (Vite)
│   ├── src/
│   │   ├── components/       # Reusable UI widgets & Plotly charts
│   │   ├── views/            # Views A, B, and C
│   │   ├── services/         # Axios API client layer
│   │   ├── App.jsx           # Root layout & routing
│   │   └── index.css         # Tailwind directives
│   ├── package.json          # npm package: wastelense
│   └── vite.config.js        # Vite build configuration
├── ml/                       # Machine learning workspace
│   ├── scripts/              # YOLO fine-tuning & evaluation scripts
│   ├── notebooks/            # Jupyter exploratory & hotspot modeling
│   ├── models/               # Saved weights & joblib estimators
│   └── evaluation/           # Confusion matrices & mAP reports
├── data/                     # Reference data & seed scripts
│   ├── reference/            # Material reference pricing tables (INR)
│   └── sample/               # Illustrative collection test records
├── docs/                     # Academic & architectural documentation
│   ├── architecture.md       # Full architectural breakdown
│   ├── api_docs.md           # REST API specification
│   ├── er_diagram.md         # Database schema & ER diagram
│   ├── setup_guide.md        # Step-by-step Windows setup guide
│   └── dataset_guide.md      # TACO/TrashNet/Roboflow preparation
├── .env.example              # Environment variable template
├── .gitignore                # Standard Git ignore rules
└── README.md                 # Project manifesto & documentation
```

---

## ⚡ 5. Quick Start (Windows PowerShell)

### Prerequisites
- Python 3.11+, Node.js 18+, MySQL Server 8.0 running locally.

### Step 1: Clone & Configure Environment
```powershell
cd C:\Users\chait\.gemini\antigravity\scratch\wastelense0.1
Copy-Item .env.example .env
```
Edit `.env` with your MySQL root credentials:
```env
DB_PASSWORD="your_mysql_password"
DATABASE_URL="mysql+pymysql://root:your_mysql_password@localhost:3306/wastelense0_1?charset=utf8mb4"
```

### Step 2: Initialize MySQL Database
```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "CREATE DATABASE IF NOT EXISTS wastelense0_1;"
```

### Step 3: Setup Backend Virtual Environment
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
```

### Step 4: Run Migrations & Seed Data
```powershell
alembic upgrade head
python backend/seed_data.py
```

### Step 5: Start FastAPI Backend Server
```powershell
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```
- Swagger API Docs: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

### Step 6: Start React Frontend Application
In a separate PowerShell window:
```powershell
cd frontend
npm install
npm run dev
```
- Application UI: [http://localhost:5173](http://localhost:5173)

---

## 🎯 6. Target Waste Classes (9 Standard Classes)

1. `PET plastic` (Polyethylene Terephthalate: bottles, food jars)
2. `HDPE plastic` (High-Density Polyethylene: detergent bottles, caps)
3. `paper` (Office paper, newspapers, magazines)
4. `cardboard` (Corrugated boxes, packaging cartons)
5. `glass` (Beverage bottles, glass jars)
6. `metal` (Aluminium beverage cans, tin food cans, scrap)
7. `organic` (Food waste, fruit peels, yard trimmings)
8. `e-waste` (Circuit boards, batteries, electronic accessories)
9. `other` (Multi-layered packaging, non-recyclable composites)

---

## 📸 7. Application Views (UI Mockup Alignment)

### View A: Citizen / User View
- Clean, intuitive waste drop-off submission interface.
- Drag-and-drop image upload with live preview.
- Browser Geolocation auto-detection (Latitude / Longitude).
- One-click **"Analyze Waste"** trigger returning real-time detection cards.

### View B: AI Analysis View
- Primary material detection card with confidence percentage.
- **Circularity Score Gauge** (0–100 scale powered by Plotly).
- **Indicative Reference Economic Value** in INR (₹) per current batch weight.
- Dynamic **Recommended Recovery Pathway** (e.g., Mechanical Recycling, Aerobic Composting, Certified E-waste Dismantler).

### View C: Admin & Facility Dashboard
- **KPI Metrics Cards:** Total Reports, Recyclable Share %, Active Geospatial Hotspots, Estimated Total Value Diverted.
- **Top Waste Types:** Interactive distribution bar chart.
- **Temporal Trends:** Daily/weekly collection trendlines.
- **Geospatial GIS Map:** Leaflet map rendering collection points and DBSCAN hotspot cluster markers.
- **Predictive Forecasting:** Time-series projection curve with "+12% next period" status badge and error indicators (MAE/RMSE).
- **Decision Support & What-If Simulator:** Interactive sliders simulating segregation policy changes and their resulting value recovery impacts.

---

## ⚠️ 8. System Limitations & Academic Disclaimers

1. **Reference Economic Values:** The INR (₹) prices displayed are **illustrative reference values** based on institutional scrap market benchmarks stored in the configurable MySQL reference table. They serve strictly as decision support metrics and **do not constitute real-time guaranteed market trading prices**.
2. **Computer Vision Constraints:** Visual detection accuracy is dependent on image resolution, ambient illumination, occlusions, and multi-object overlapping. Extreme contamination (e.g., mud or oil coating) may degrade visual classification accuracy.
3. **Pretrained YOLO Fallback:** When custom fine-tuned weights (`best.pt`) are absent, the system automatically runs on a pretrained YOLOv8 model (`yolov8n.pt`) with category mapping heuristic to guarantee seamless end-to-end execution.

---

## 👥 Project Information

- **Institution:** Presidency University, Bengaluru
- **Degree Program:** Bachelor of Computer Applications (BCA) Final-Year Mini Project
- **Project Lead / Author:** Presidency University BCA Student Team
- **Academic Advisor:** Department of Computer Science & Applications
