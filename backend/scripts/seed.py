"""
WasteLense0.1 Database Seeding Script
Populates the MySQL database (wastelense0_1) with:
1. Configurable material reference matrix (with illustrative INR reference values).
2. Default administrator account with bcrypt-hashed credentials.
3. ~200 realistic synthetic waste collection reports & detections around Bengaluru
   across the last 6 months (180 days) for spatial clustering & time-series forecasting.

Safe to re-run: Uses upsert / count checks to maintain idempotency.
"""

import sys
import os
import random
import uuid
from datetime import datetime, timedelta
from decimal import Decimal
import bcrypt

# Ensure root directory is on PYTHONPATH
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from backend.app.core.database import SessionLocal
from backend.app.models.enums import (
    RecoverabilityLevel,
    ContaminationLevel,
    ReportStatus,
    ImpactLevel,
)
from backend.app.models.models import (
    User,
    WasteReport,
    Detection,
    RecoveryAssessment,
    MaterialReference,
    Recommendation,
)

# Reference benchmark pricing matrix (Values in INR per kg).
# NOTE: These values are illustrative benchmark reference figures for decision
# support and academic simulation, not live guaranteed commodity market prices.
MATERIAL_SEED_DATA = [
    {
        "material_code": "PET_PLASTIC",
        "material_name": "PET Plastic Bottles & Clear Containers",
        "recyclability_level": RecoverabilityLevel.HIGH,
        "base_recyclability": Decimal("90.00"),
        "default_value_min_per_kg": Decimal("15.00"),
        "default_value_max_per_kg": Decimal("25.00"),
        "standard_pathway": "Mechanical Plastic Flaking & Repelletization",
        "description": "High-purity Polyethylene Terephthalate from beverage bottles and food containers.",
    },
    {
        "material_code": "HDPE_PLASTIC",
        "material_name": "HDPE Plastic Jugs & Chemical Containers",
        "recyclability_level": RecoverabilityLevel.HIGH,
        "base_recyclability": Decimal("88.00"),
        "default_value_min_per_kg": Decimal("18.00"),
        "default_value_max_per_kg": Decimal("28.00"),
        "standard_pathway": "Direct Polymer Extrusion & Injection Molding",
        "description": "High-Density Polyethylene from detergent bottles, shampoo jars, and industrial containers.",
    },
    {
        "material_code": "PAPER",
        "material_name": "Office Paper, Newsprint & Mixed Sheets",
        "recyclability_level": RecoverabilityLevel.MEDIUM,
        "base_recyclability": Decimal("82.00"),
        "default_value_min_per_kg": Decimal("8.00"),
        "default_value_max_per_kg": Decimal("14.00"),
        "standard_pathway": "De-inking & Pulp Secondary Paper Mill",
        "description": "White ledger office paper, newspapers, magazines, and non-waxed paper documents.",
    },
    {
        "material_code": "CARDBOARD",
        "material_name": "Corrugated Cardboard & Brown Packaging",
        "recyclability_level": RecoverabilityLevel.HIGH,
        "base_recyclability": Decimal("85.00"),
        "default_value_min_per_kg": Decimal("9.00"),
        "default_value_max_per_kg": Decimal("16.00"),
        "standard_pathway": "Corrugated Medium & Kraft Pulp Recycling",
        "description": "Dry corrugated cardboard boxes, packaging cartons, and clean paperboard.",
    },
    {
        "material_code": "GLASS",
        "material_name": "Clear & Colored Glass Cullet",
        "recyclability_level": RecoverabilityLevel.MEDIUM,
        "base_recyclability": Decimal("70.00"),
        "default_value_min_per_kg": Decimal("2.00"),
        "default_value_max_per_kg": Decimal("5.00"),
        "standard_pathway": "Cullet Crushing & High-Temperature Furnace Remelt",
        "description": "Intact or crushed glass bottles, jars, and beverage glassware.",
    },
    {
        "material_code": "METAL",
        "material_name": "Aluminium Cans & Ferrous Scrap Metal",
        "recyclability_level": RecoverabilityLevel.HIGH,
        "base_recyclability": Decimal("95.00"),
        "default_value_min_per_kg": Decimal("25.00"),
        "default_value_max_per_kg": Decimal("55.00"),
        "standard_pathway": "Smelting & Ingot Casting Secondary Smelter",
        "description": "Aluminium beverage cans, food tin cans, wires, and light structural metal scrap.",
    },
    {
        "material_code": "ORGANIC",
        "material_name": "Organic Food & Biodegradable Kitchen Waste",
        "recyclability_level": RecoverabilityLevel.HIGH,
        "base_recyclability": Decimal("75.00"),
        "default_value_min_per_kg": Decimal("1.50"),
        "default_value_max_per_kg": Decimal("3.50"),
        "standard_pathway": "Aerobic Composting & Biomethanation Energy Plant",
        "description": "Vegetable peels, food scraps, garden leaves, and non-animal organic remains.",
    },
    {
        "material_code": "E_WASTE",
        "material_name": "Electronic Scrap, PCBs & Small Appliances",
        "recyclability_level": RecoverabilityLevel.HIGH,
        "base_recyclability": Decimal("80.00"),
        "default_value_min_per_kg": Decimal("40.00"),
        "default_value_max_per_kg": Decimal("120.00"),
        "standard_pathway": "Certified WEEE Dismantling & Precious Metal Refining",
        "description": "Printed circuit boards, lithium batteries, cable assemblies, and broken peripherals.",
    },
    {
        "material_code": "OTHER",
        "material_name": "Composite Multi-Layer Packaging & Low-Grade Refuse",
        "recyclability_level": RecoverabilityLevel.LOW,
        "base_recyclability": Decimal("20.00"),
        "default_value_min_per_kg": Decimal("0.50"),
        "default_value_max_per_kg": Decimal("2.00"),
        "standard_pathway": "Refuse Derived Fuel (RDF) & Thermal Energy Recovery",
        "description": "Multi-layer laminate sachets, soiled sanitary items, and mixed unsegregated discards.",
    },
]

# Bengaluru geospatial hubs for realistic clustering around Presidency University & key zones
BENGALURU_HUBS = [
    {"name": "Presidency University Campus", "lat": 13.1672, "lng": 77.5348, "weight": 0.30},
    {"name": "Yelahanka New Town Zone", "lat": 13.1007, "lng": 77.5963, "weight": 0.20},
    {"name": "Hebbal Commercial Hub", "lat": 13.0358, "lng": 77.5970, "weight": 0.15},
    {"name": "Manyata Tech Park Area", "lat": 13.0475, "lng": 77.6214, "weight": 0.15},
    {"name": "Koramangala 5th Block", "lat": 12.9352, "lng": 77.6245, "weight": 0.10},
    {"name": "Electronic City Phase 1", "lat": 12.8452, "lng": 77.6602, "weight": 0.10},
]

RECOMMENDATION_SEED_DATA = [
    {
        "title": "Establish Dedicated PET & HDPE Segregation Bins at Presidency Cafeteria",
        "category": "INFRASTRUCTURE",
        "description": "High volumes of clean beverage bottles detected around campus food courts. Deploy color-coded bins to capture ₹15-25/kg recyclable plastic value directly at the source.",
        "impact_level": ImpactLevel.HIGH,
        "target_audience": "Campus Facility Manager",
    },
    {
        "title": "On-Campus Aerobic Windrow Composting for Academic Block Organics",
        "category": "CIRCULAR_PROCESS",
        "description": "Convert ~400 kg/month of dining and landscaping green waste into rich organic compost for university grounds, eliminating off-site transportation costs.",
        "impact_level": ImpactLevel.HIGH,
        "target_audience": "Sustainability Office",
    },
    {
        "title": "Bi-Monthly E-Waste Collection Drive with Certified Recyclers",
        "category": "LOGISTICS",
        "description": "Partner with KSPCB-registered e-waste dismantlers to securely dispose of laboratory computer boards, batteries, and cables while recovering ₹40-120/kg value.",
        "impact_level": ImpactLevel.MEDIUM,
        "target_audience": "IT Infrastructure Team",
    },
    {
        "title": "Automated Moisture & Contamination Inspection at Central Baling Station",
        "category": "QUALITY_CONTROL",
        "description": "Implement quick OpenCV visual check to detect wet paper and contaminated cardboard before bailing, preventing degradation of fiber circularity.",
        "impact_level": ImpactLevel.MEDIUM,
        "target_audience": "Waste Operations Lead",
    },
]


def hash_password(password: str) -> str:
    """Generate bcrypt hashed password."""
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def seed_database():
    session = SessionLocal()
    try:
        print("[1/4] Seeding Material Reference Table...")
        for item in MATERIAL_SEED_DATA:
            existing = (
                session.query(MaterialReference)
                .filter_by(material_code=item["material_code"])
                .first()
            )
            if not existing:
                ref = MaterialReference(**item)
                session.add(ref)
            else:
                for k, v in item.items():
                    setattr(existing, k, v)
        session.commit()
        print(" -> Material reference table populated successfully.")

        print("[2/4] Seeding Admin User...")
        admin = session.query(User).filter_by(username="admin").first()
        if not admin:
            admin_user = User(
                username="admin",
                email="admin@wastelense.org",
                hashed_password=hash_password("admin123"),
                full_name="System Administrator",
                role="admin",
                is_active=True,
            )
            session.add(admin_user)
            session.commit()
            print(" -> Default admin user created (username: admin, email: admin@wastelense.org).")
        else:
            print(" -> Default admin user already exists.")

        print("[3/4] Seeding Recommendations...")
        for rec in RECOMMENDATION_SEED_DATA:
            exists = session.query(Recommendation).filter_by(title=rec["title"]).first()
            if not exists:
                session.add(Recommendation(**rec))
        session.commit()
        print(" -> Circular recommendations seeded.")

        print("[4/4] Checking and Seeding ~200 Synthetic Waste Reports...")
        current_count = session.query(WasteReport).count()
        target_count = 200

        if current_count >= target_count:
            print(f" -> Already contains {current_count} reports. Skipping synthetic report generation.")
        else:
            needed = target_count - current_count
            print(f" -> Generating {needed} synthetic reports across Bengaluru coordinates...")

            # Load material reference lookup
            materials = session.query(MaterialReference).all()
            mat_by_name = {m.material_name: m for m in materials}
            mat_list = list(mat_by_name.values())

            # Distribution weights for materials (plastics, cardboard, organic are most frequent)
            mat_weights = [0.22, 0.12, 0.15, 0.18, 0.08, 0.07, 0.12, 0.04, 0.02]

            hub_choices = [h["name"] for h in BENGALURU_HUBS]
            hub_weights = [h["weight"] for h in BENGALURU_HUBS]
            hub_map = {h["name"]: h for h in BENGALURU_HUBS}

            now = datetime.now()

            # Reproducible seed for synthetic records
            random.seed(42)

            for i in range(needed):
                # Pick a hub based on weight
                hub_name = random.choices(hub_choices, weights=hub_weights, k=1)[0]
                hub = hub_map[hub_name]

                # Jitter coordinate around hub (approx +/- 400-800 meters)
                lat_jitter = random.gauss(0, 0.004)
                lng_jitter = random.gauss(0, 0.004)
                lat = Decimal(str(round(hub["lat"] + lat_jitter, 7)))
                lng = Decimal(str(round(hub["lng"] + lng_jitter, 7)))

                # Timestamp spread over last 180 days
                days_ago = random.uniform(0, 180)
                report_time = now - timedelta(days=days_ago, hours=random.uniform(0, 23))

                # Weight in kg (0.5 kg to 18.0 kg)
                quantity = Decimal(str(round(random.uniform(0.5, 18.0), 2)))

                # Waste status
                status = ReportStatus.PROCESSED

                # Selected material
                mat = random.choices(mat_list, weights=mat_weights, k=1)[0]

                # Condition and contamination
                condition_grade = random.choices(["Clean", "Moderate", "Degraded"], weights=[0.55, 0.30, 0.15], k=1)[0]
                if condition_grade == "Clean":
                    contam_level = ContaminationLevel.LOW
                    contam_pct = Decimal(str(round(random.uniform(1.0, 14.0), 2)))
                    condition_score = Decimal("100.00")
                elif condition_grade == "Moderate":
                    contam_level = ContaminationLevel.MEDIUM
                    contam_pct = Decimal(str(round(random.uniform(15.0, 38.0), 2)))
                    condition_score = Decimal("65.00")
                else:
                    contam_level = ContaminationLevel.HIGH
                    contam_pct = Decimal(str(round(random.uniform(40.0, 75.0), 2)))
                    condition_score = Decimal("30.00")

                # Circularity Score formula:
                # 0.40 * base_recyclability + 0.35 * (100 - contamination_pct) + 0.25 * condition_score
                circ_score = (
                    Decimal("0.40") * mat.base_recyclability
                    + Decimal("0.35") * (Decimal("100.00") - contam_pct)
                    + Decimal("0.25") * condition_score
                )
                circ_score = max(Decimal("10.00"), min(Decimal("99.00"), round(circ_score, 2)))

                # Recoverability classification
                if circ_score >= Decimal("70.00"):
                    rec_level = RecoverabilityLevel.HIGH
                elif circ_score >= Decimal("45.00"):
                    rec_level = RecoverabilityLevel.MEDIUM
                else:
                    rec_level = RecoverabilityLevel.LOW

                # Economic reference value range in INR
                quality_factor = circ_score / Decimal("100.00")
                val_min = round(quantity * mat.default_value_min_per_kg * quality_factor, 2)
                val_max = round(quantity * mat.default_value_max_per_kg * quality_factor, 2)

                # Report UID and simulated image path
                report_uid = str(uuid.uuid4())
                img_path = f"backend/uploads/{report_uid}.jpg"

                # Create WasteReport
                report = WasteReport(
                    report_uid=report_uid,
                    user_id=admin.id if admin else None,
                    image_path=img_path,
                    quantity_kg=quantity,
                    latitude=lat,
                    longitude=lng,
                    recorded_at=report_time,
                    status=status,
                    notes=f"Synthetic collection batch logged at {hub['name']}",
                    created_at=report_time,
                    updated_at=report_time,
                )
                session.add(report)
                session.flush()

                # Create Detection
                confidence = Decimal(str(round(random.uniform(0.78, 0.98), 4)))
                detection = Detection(
                    report_id=report.id,
                    material_type=mat.material_name,
                    confidence=confidence,
                    condition_grade=condition_grade,
                    contamination_level=contam_level,
                    contamination_pct=contam_pct,
                    bounding_boxes=[{"box": [50, 60, 420, 480], "label": mat.material_name, "conf": float(confidence)}],
                    model_version="yolov8n-waste-v1",
                    created_at=report_time,
                    updated_at=report_time,
                )
                session.add(detection)

                # Create Recovery Assessment
                assessment = RecoveryAssessment(
                    report_id=report.id,
                    recoverability_level=rec_level,
                    reference_value_min=val_min,
                    reference_value_max=val_max,
                    circularity_score=circ_score,
                    recommended_pathway=mat.standard_pathway,
                    calculation_breakdown={
                        "base_recyclability": float(mat.base_recyclability),
                        "contamination_pct": float(contam_pct),
                        "condition_score": float(condition_score),
                        "formula": "0.40 * base + 0.35 * (100 - contam) + 0.25 * cond",
                    },
                    created_at=report_time,
                    updated_at=report_time,
                )
                session.add(assessment)

            session.commit()
            total_now = session.query(WasteReport).count()
            print(f" -> Successfully seeded synthetic dataset. Total waste reports in DB: {total_now}")

    except Exception as e:
        session.rollback()
        print(f"ERROR: Failed during seeding: {e}", file=sys.stderr)
        raise
    finally:
        session.close()


if __name__ == "__main__":
    print("Starting WasteLense0.1 Database Seeding...")
    seed_database()
    print("Seeding script completed.")
