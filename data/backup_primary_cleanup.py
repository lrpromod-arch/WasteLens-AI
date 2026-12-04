import json
import sys
from datetime import date, datetime
from decimal import Decimal
from sqlalchemy import text

sys.path.insert(0, r"C:\Users\chait\.gemini\antigravity\scratch\wastelense0.1")
from backend.app.core.database import engine


def enc(v):
    if isinstance(v, (datetime, date)):
        return v.isoformat()
    if isinstance(v, Decimal):
        return str(v)
    return v


with engine.connect() as conn:
    ids = [r[0] for r in conn.execute(text("SELECT id FROM waste_reports WHERE id BETWEEN 1 AND 202 ORDER BY id"))]
    data = {
        "database": "wastelense0_1",
        "scope": "confirmed synthetic seed reports and development test reports",
        "report_ids": ids,
        "tables": {},
    }
    for table, query in {
        "waste_reports": "SELECT * FROM waste_reports WHERE id BETWEEN 1 AND 202 ORDER BY id",
        "detections": "SELECT * FROM detections WHERE report_id BETWEEN 1 AND 202 ORDER BY report_id",
        "recovery_assessments": "SELECT * FROM recovery_assessments WHERE report_id BETWEEN 1 AND 202 ORDER BY report_id",
    }.items():
        data["tables"][table] = [
            {k: enc(v) for k, v in dict(row).items()} for row in conn.execute(text(query)).mappings()
        ]

with open(sys.argv[1], "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2)

print(sys.argv[1])
print("reports_backed_up", len(data["tables"]["waste_reports"]))
print("detections_backed_up", len(data["tables"]["detections"]))
print("assessments_backed_up", len(data["tables"]["recovery_assessments"]))
