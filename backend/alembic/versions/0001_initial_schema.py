"""Initial schema migration for WasteLense0.1

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-11-09 20:55:00.000000

"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. users table
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("username", sa.String(length=50), nullable=False),
        sa.Column("email", sa.String(length=120), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=100), nullable=True),
        sa.Column("role", sa.String(length=20), nullable=False, server_default="citizen"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_users_id", "users", ["id"], unique=False)
    op.create_index("ix_users_username", "users", ["username"], unique=True)
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    # 2. waste_reports table
    op.create_table(
        "waste_reports",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("report_uid", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("image_path", sa.String(length=255), nullable=False),
        sa.Column("quantity_kg", sa.Numeric(precision=8, scale=2), nullable=False, server_default="1.00"),
        sa.Column("latitude", sa.Numeric(precision=10, scale=7), nullable=False),
        sa.Column("longitude", sa.Numeric(precision=10, scale=7), nullable=False),
        sa.Column("recorded_at", sa.DateTime(), nullable=False),
        sa.Column(
            "status",
            sa.Enum("PENDING", "PROCESSED", "REJECTED", name="report_status_enum"),
            nullable=False,
            server_default="PENDING",
        ),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_waste_reports_id", "waste_reports", ["id"], unique=False)
    op.create_index("ix_waste_reports_report_uid", "waste_reports", ["report_uid"], unique=True)
    op.create_index("ix_waste_reports_user_id", "waste_reports", ["user_id"], unique=False)
    op.create_index("ix_waste_reports_recorded_at", "waste_reports", ["recorded_at"], unique=False)
    op.create_index("ix_waste_reports_lat_lng", "waste_reports", ["latitude", "longitude"], unique=False)

    # 3. detections table
    op.create_table(
        "detections",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("report_id", sa.Integer(), nullable=False),
        sa.Column("material_type", sa.String(length=50), nullable=False),
        sa.Column("confidence", sa.Numeric(precision=5, scale=4), nullable=False),
        sa.Column("condition_grade", sa.String(length=20), nullable=False),
        sa.Column(
            "contamination_level",
            sa.Enum("LOW", "MEDIUM", "HIGH", name="contamination_level_enum"),
            nullable=False,
            server_default="LOW",
        ),
        sa.Column("contamination_pct", sa.Numeric(precision=5, scale=2), nullable=False, server_default="0.00"),
        sa.Column("bounding_boxes", sa.JSON(), nullable=True),
        sa.Column("model_version", sa.String(length=50), nullable=False, server_default="yolov8n-waste-v1"),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["report_id"], ["waste_reports.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("report_id"),
    )
    op.create_index("ix_detections_id", "detections", ["id"], unique=False)
    op.create_index("ix_detections_material_type", "detections", ["material_type"], unique=False)

    # 4. recovery_assessments table
    op.create_table(
        "recovery_assessments",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("report_id", sa.Integer(), nullable=False),
        sa.Column(
            "recoverability_level", sa.Enum("HIGH", "MEDIUM", "LOW", name="recoverability_level_enum"), nullable=False
        ),
        sa.Column("reference_value_min", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("reference_value_max", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("circularity_score", sa.Numeric(precision=5, scale=2), nullable=False),
        sa.Column("recommended_pathway", sa.String(length=100), nullable=False),
        sa.Column("calculation_breakdown", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["report_id"], ["waste_reports.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("report_id"),
    )
    op.create_index("ix_recovery_assessments_id", "recovery_assessments", ["id"], unique=False)
    op.create_index(
        "ix_recovery_assessments_circularity_score", "recovery_assessments", ["circularity_score"], unique=False
    )
    op.create_index(
        "ix_recovery_assessments_recoverability_level", "recovery_assessments", ["recoverability_level"], unique=False
    )

    # 5. material_reference table
    op.create_table(
        "material_reference",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("material_code", sa.String(length=30), nullable=False),
        sa.Column("material_name", sa.String(length=60), nullable=False),
        sa.Column(
            "recyclability_level",
            sa.Enum("HIGH", "MEDIUM", "LOW", name="material_recyclability_enum"),
            nullable=False,
            server_default="HIGH",
        ),
        sa.Column("base_recyclability", sa.Numeric(precision=5, scale=2), nullable=False),
        sa.Column("default_value_min_per_kg", sa.Numeric(precision=8, scale=2), nullable=False),
        sa.Column("default_value_max_per_kg", sa.Numeric(precision=8, scale=2), nullable=False),
        sa.Column("standard_pathway", sa.String(length=100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_material_reference_id", "material_reference", ["id"], unique=False)
    op.create_index("ix_material_reference_material_code", "material_reference", ["material_code"], unique=True)

    # 6. hotspots table
    op.create_table(
        "hotspots",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("cluster_identifier", sa.String(length=50), nullable=False),
        sa.Column("centroid_lat", sa.Numeric(precision=10, scale=7), nullable=False),
        sa.Column("centroid_lng", sa.Numeric(precision=10, scale=7), nullable=False),
        sa.Column("report_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_quantity_kg", sa.Numeric(precision=10, scale=2), nullable=False, server_default="0.00"),
        sa.Column("primary_waste_type", sa.String(length=50), nullable=False),
        sa.Column("severity_score", sa.Numeric(precision=5, scale=2), nullable=False, server_default="0.00"),
        sa.Column("radius_meters", sa.Numeric(precision=8, scale=2), nullable=True),
        sa.Column("generated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_hotspots_id", "hotspots", ["id"], unique=False)
    op.create_index("ix_hotspots_cluster_identifier", "hotspots", ["cluster_identifier"], unique=False)
    op.create_index("ix_hotspots_generated_at", "hotspots", ["generated_at"], unique=False)
    op.create_index("ix_hotspots_lat_lng", "hotspots", ["centroid_lat", "centroid_lng"], unique=False)

    # 7. forecasts table
    op.create_table(
        "forecasts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("target_metric", sa.String(length=50), nullable=False),
        sa.Column("horizon_label", sa.String(length=30), nullable=False),
        sa.Column("forecast_date", sa.Date(), nullable=False),
        sa.Column("predicted_value", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("lower_bound", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("upper_bound", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("mae_score", sa.Numeric(precision=8, scale=4), nullable=True),
        sa.Column("rmse_score", sa.Numeric(precision=8, scale=4), nullable=True),
        sa.Column("model_type", sa.String(length=50), nullable=False, server_default="ridge_regression"),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_forecasts_id", "forecasts", ["id"], unique=False)
    op.create_index("ix_forecasts_target_metric", "forecasts", ["target_metric"], unique=False)
    op.create_index("ix_forecasts_forecast_date", "forecasts", ["forecast_date"], unique=False)

    # 8. recommendations table
    op.create_table(
        "recommendations",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("title", sa.String(length=100), nullable=False),
        sa.Column("category", sa.String(length=50), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column(
            "impact_level",
            sa.Enum("HIGH", "MEDIUM", "LOW", name="recommendation_impact_enum"),
            nullable=False,
            server_default="MEDIUM",
        ),
        sa.Column("target_audience", sa.String(length=50), nullable=False, server_default="Facility Manager"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recommendations_id", "recommendations", ["id"], unique=False)
    op.create_index("ix_recommendations_category", "recommendations", ["category"], unique=False)


def downgrade() -> None:
    op.drop_table("recommendations")
    op.drop_table("forecasts")
    op.drop_table("hotspots")
    op.drop_table("material_reference")
    op.drop_table("recovery_assessments")
    op.drop_table("detections")
    op.drop_table("waste_reports")
    op.drop_table("users")
