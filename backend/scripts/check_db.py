"""
WasteLense0.1 Database Health & Verification Script
Connects to the MySQL database (wastelense0_1) and prints:
1. Database connectivity status
2. Current row count for each table
3. Summary of sample records
"""

import sys
import os

# Ensure root directory is on PYTHONPATH
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

# Ensure UTF-8 output encoding on Windows consoles
if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from sqlalchemy import inspect
from backend.app.core.config import settings
from backend.app.core.database import SessionLocal, engine
from backend.app.models.models import (
    User,
    WasteReport,
    Detection,
    RecoveryAssessment,
    MaterialReference,
    Hotspot,
    Forecast,
    Recommendation,
)


def verify_database():
    print("=" * 65)
    print("  WasteLense0.1 — Database Connectivity & Verification")
    print("=" * 65)
    print(f"Target Database Host : {settings.DB_HOST}:{settings.DB_PORT}")
    print(f"Database Name        : {settings.DB_NAME}")
    print(f"User                 : {settings.DB_USER}")
    print("-" * 65)

    try:
        # Check connection
        inspector = inspect(engine)
        table_names = inspector.get_table_names()
        print("Connection Status    : SUCCESS")
        print(f"Discovered Tables    : {len(table_names)} tables found ({', '.join(table_names)})")
        print("-" * 65)

        session = SessionLocal()
        models = [
            ("users", User),
            ("waste_reports", WasteReport),
            ("detections", Detection),
            ("recovery_assessments", RecoveryAssessment),
            ("material_reference", MaterialReference),
            ("hotspots", Hotspot),
            ("forecasts", Forecast),
            ("recommendations", Recommendation),
        ]

        print(f"{'Table Name':<25} | {'Row Count':<12} | {'Status'}")
        print("-" * 65)

        total_rows = 0
        for name, model in models:
            try:
                count = session.query(model).count()
                total_rows += count
                status = "OK" if count > 0 else "EMPTY"
                print(f"{name:<25} | {count:<12} | {status}")
            except Exception as ex:
                print(f"{name:<25} | {'ERR':<12} | {ex}")

        print("-" * 65)
        print(f"Total Database Rows  : {total_rows}")

        # Show illustrative sample from material_reference if present
        ref_count = session.query(MaterialReference).count()
        if ref_count > 0:
            sample_mat = session.query(MaterialReference).first()
            print("-" * 65)
            print(f"Sample Material Ref  : {sample_mat.material_name} ({sample_mat.material_code})")
            print(
                f"Reference Range      : INR {sample_mat.default_value_min_per_kg} - {sample_mat.default_value_max_per_kg} / kg"
            )
            print(f"Standard Pathway     : {sample_mat.standard_pathway}")

        # Show illustrative sample from waste_reports
        report_count = session.query(WasteReport).count()
        if report_count > 0:
            sample_rep = session.query(WasteReport).first()
            print("-" * 65)
            print(f"Sample Waste Report  : UID {sample_rep.report_uid}")
            print(f"Coordinates          : ({sample_rep.latitude}, {sample_rep.longitude})")
            print(f"Quantity             : {sample_rep.quantity_kg} kg | Recorded: {sample_rep.recorded_at}")
            if sample_rep.detection:
                print(
                    f"Detected Material    : {sample_rep.detection.material_type} ({sample_rep.detection.confidence * 100:.1f}%)"
                )
            if sample_rep.recovery_assessment:
                print(
                    f"Circularity Score    : {sample_rep.recovery_assessment.circularity_score}/100 [{sample_rep.recovery_assessment.recoverability_level}]"
                )

        print("=" * 65)
        session.close()
        return True
    except Exception as e:
        print(f"\n[!] Database Verification FAILED: {e}", file=sys.stderr)
        print("\nPlease check:")
        print(" 1. Is MySQL Server running on your machine? (Get-Service *mysql*)")
        print(" 2. Does the database 'wastelense0_1' exist? (CREATE DATABASE wastelense0_1;)")
        print(" 3. Are credentials in your .env file correct?")
        return False


if __name__ == "__main__":
    success = verify_database()
    sys.exit(0 if success else 1)
