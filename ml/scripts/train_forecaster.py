"""
WasteLense0.1 — Standalone Waste Forecasting Model Trainer.

Trains Scikit-Learn Ridge regression model on historical daily collection data,
evaluates MAE/RMSE metrics, and serializes the estimator to ml/models/forecast_model.joblib.

Usage:
  python ml/scripts/train_forecaster.py
"""

from __future__ import annotations

import sys
from datetime import datetime, timedelta
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, root_mean_squared_error

# Add project root to path
ROOT_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT_DIR))

from backend.app.core.database import SessionLocal  # noqa: E402
from backend.app.models.models import WasteReport  # noqa: E402

MODEL_PATH = ROOT_DIR / "ml" / "models" / "forecast_model.joblib"


def train_forecasting_model():
    print("=" * 65)
    print("  WasteLense0.1 — Waste Forecasting Model Training")
    print("=" * 65)

    session = SessionLocal()
    reports = []
    try:
        try:
            reports = (
                session.query(WasteReport.recorded_at, WasteReport.quantity_kg)
                .order_by(WasteReport.recorded_at.asc())
                .all()
            )
        except Exception as db_err:
            print(f"[*] Note: Could not query local MySQL ({db_err}).")
            print("[*] Generating synthetic historical telemetry baseline for model training...")
            reports = []

        if len(reports) < 10:
            if len(reports) > 0:
                print("[!] Insufficient records in database. Generating synthetic series for training...")
            now = datetime.now()
            data = []
            for i in range(120):
                d = now - timedelta(days=120 - i)
                base = 25.0 + (i * 0.12)
                dow = d.weekday()
                weekend_boost = 6.0 if dow in [5, 6] else 0.0
                noise = np.random.normal(0, 3.5)
                qty = max(5.0, base + weekend_boost + noise)
                data.append({"date": d.date(), "quantity_kg": qty})
            daily = pd.DataFrame(data)
        else:
            df = pd.DataFrame([
                {"timestamp": r.recorded_at, "quantity_kg": float(r.quantity_kg)}
                for r in reports
            ])
            df["date"] = df["timestamp"].dt.date
            daily = df.groupby("date").agg(quantity_kg=("quantity_kg", "sum")).reset_index().sort_values("date")

        daily["date_dt"] = pd.to_datetime(daily["date"])
        start_date = daily["date_dt"].min()
        daily["t"] = (daily["date_dt"] - start_date).dt.days
        daily["day_of_week"] = daily["date_dt"].dt.dayofweek
        daily["is_weekend"] = daily["day_of_week"].isin([5, 6]).astype(int)

        dow_dummies = pd.get_dummies(daily["day_of_week"], prefix="dow", dtype=float)
        X = pd.concat([daily[["t", "is_weekend"]], dow_dummies], axis=1)
        y = daily["quantity_kg"].values

        split_idx = max(5, int(len(daily) * 0.8))
        X_train, X_val = X.iloc[:split_idx], X.iloc[split_idx:]
        y_train, y_val = y[:split_idx], y[split_idx:]

        model = Ridge(alpha=1.0)
        model.fit(X_train, y_train)

        val_preds = model.predict(X_val)
        mae = float(mean_absolute_error(y_val, val_preds))
        rmse = float(root_mean_squared_error(y_val, val_preds))

        # Refit on full series
        model.fit(X, y)

        MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(model, MODEL_PATH)

        print(f" -> Historical Training Days : {len(daily)}")
        print(f" -> Validation MAE           : {mae:.3f} kg")
        print(f" -> Validation RMSE          : {rmse:.3f} kg")
        print(f" -> Serialized Model Path    : {MODEL_PATH}")
        print("=" * 65)
        print("  Model Training & Serialization Completed Successfully!")
        print("=" * 65)
        return True

    finally:
        session.close()


if __name__ == "__main__":
    train_forecasting_model()
