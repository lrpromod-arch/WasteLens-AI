import sys
from sqlalchemy import text, inspect
sys.path.insert(0, r"C:\Users\chait\.gemini\antigravity\scratch\wastelense0.1")
from backend.app.core.config import settings
from backend.app.core.database import engine
print("DB_NAME", settings.DB_NAME)
print("DB_HOST", settings.DB_HOST)
print("DB_USER", settings.DB_USER)
with engine.connect() as conn:
    print("TABLES", ",".join(inspect(conn).get_table_names()))
    for table in ["users","waste_reports","detections","recovery_assessments","material_reference","hotspots","forecasts","recommendations"]:
        try:
            print("COUNT", table, conn.execute(text(f"SELECT COUNT(*) FROM `{table}`")).scalar())
        except Exception as exc:
            print("COUNT_ERROR", table, type(exc).__name__, str(exc))
    rows=conn.execute(text("SELECT id, user_id, image_path, quantity_kg, recorded_at, status, notes FROM waste_reports WHERE id IN (200,201,202) ORDER BY id")).mappings().all()
    print("NAMED_REPORTS", [dict(r) for r in rows])
    for rid in [200,201,202]:
        for table in ["detections","recovery_assessments"]:
            print("DEPENDENT", rid, table, conn.execute(text(f"SELECT COUNT(*) FROM `{table}` WHERE report_id=:rid"), {"rid":rid}).scalar())
    print("SYNTHETIC_NOTES", conn.execute(text("SELECT COUNT(*) FROM waste_reports WHERE notes LIKE 'Synthetic collection batch logged at %'" )).scalar())
    print("SYNTHETIC_PATHS", conn.execute(text("SELECT COUNT(*) FROM waste_reports WHERE image_path LIKE '%/uploads/%' OR image_path LIKE 'backend/uploads/%'" )).scalar())
    print("USER_IDS", conn.execute(text("SELECT user_id, COUNT(*) c FROM waste_reports GROUP BY user_id ORDER BY c DESC")).all())
