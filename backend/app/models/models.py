import uuid
from sqlalchemy import (
    Column,
    Integer,
    String,
    Numeric,
    DateTime,
    Date,
    Boolean,
    Text,
    JSON,
    ForeignKey,
    Index,
    Enum as SAEnum,
    func,
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base
from backend.app.models.enums import (
    RecoverabilityLevel,
    ContaminationLevel,
    ImpactLevel,
    ReportStatus,
)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(100), nullable=True)
    role = Column(String(20), default="citizen", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    credential_version = Column(Integer, default=0, server_default="0", nullable=False)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    reports = relationship(
        "WasteReport",
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def __repr__(self) -> str:
        return f"<User id={self.id} username='{self.username}' role='{self.role}'>"


class TokenRevocation(Base):
    __tablename__ = "token_revocations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    jti = Column(String(64), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False, index=True)
    revoked_at = Column(DateTime, server_default=func.now(), nullable=False)

    def __repr__(self) -> str:
        return f"<TokenRevocation jti='{self.jti}' user_id={self.user_id}>"


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(64), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False, index=True)
    used_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    def __repr__(self) -> str:
        return f"<PasswordResetToken id={self.id} user_id={self.user_id}>"


class WasteReport(Base):
    __tablename__ = "waste_reports"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    report_uid = Column(
        String(36),
        unique=True,
        nullable=False,
        index=True,
        default=lambda: str(uuid.uuid4()),
    )
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    image_path = Column(String(255), nullable=False)
    quantity_kg = Column(Numeric(8, 2), default=1.00, nullable=False)
    latitude = Column(Numeric(10, 7), nullable=False)
    longitude = Column(Numeric(10, 7), nullable=False)
    recorded_at = Column(DateTime, nullable=False, index=True)
    status = Column(
        SAEnum(ReportStatus, name="report_status_enum"),
        default=ReportStatus.PENDING,
        nullable=False,
    )
    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    user = relationship("User", back_populates="reports")
    detection = relationship(
        "Detection",
        back_populates="report",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    recovery_assessment = relationship(
        "RecoveryAssessment",
        back_populates="report",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    # Composite index on latitude and longitude for geospatial queries
    __table_args__ = (Index("ix_waste_reports_lat_lng", "latitude", "longitude"),)

    def __repr__(self) -> str:
        return f"<WasteReport id={self.id} uid='{self.report_uid}' qty={self.quantity_kg}kg>"


class Detection(Base):
    __tablename__ = "detections"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    report_id = Column(
        Integer,
        ForeignKey("waste_reports.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    material_type = Column(String(50), nullable=False, index=True)
    confidence = Column(Numeric(5, 4), nullable=False)
    condition_grade = Column(String(20), nullable=False)  # Clean, Moderate, Degraded
    contamination_level = Column(
        SAEnum(ContaminationLevel, name="contamination_level_enum"),
        nullable=False,
        default=ContaminationLevel.LOW,
    )
    contamination_pct = Column(Numeric(5, 2), nullable=False, default=0.00)
    bounding_boxes = Column(JSON, nullable=True)
    model_version = Column(String(50), default="yolov8n-waste-v1", nullable=False)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    report = relationship("WasteReport", back_populates="detection")

    def __repr__(self) -> str:
        return (
            f"<Detection id={self.id} report_id={self.report_id} "
            f"material='{self.material_type}' conf={self.confidence}>"
        )


class RecoveryAssessment(Base):
    __tablename__ = "recovery_assessments"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    report_id = Column(
        Integer,
        ForeignKey("waste_reports.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    recoverability_level = Column(
        SAEnum(RecoverabilityLevel, name="recoverability_level_enum"),
        nullable=False,
        index=True,
    )
    reference_value_min = Column(Numeric(10, 2), nullable=False)
    reference_value_max = Column(Numeric(10, 2), nullable=False)
    circularity_score = Column(Numeric(5, 2), nullable=False, index=True)
    recommended_pathway = Column(String(100), nullable=False)
    calculation_breakdown = Column(JSON, nullable=True)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    report = relationship("WasteReport", back_populates="recovery_assessment")

    def __repr__(self) -> str:
        return (
            f"<RecoveryAssessment id={self.id} report_id={self.report_id} "
            f"score={self.circularity_score} pathway='{self.recommended_pathway}'>"
        )


class MaterialReference(Base):
    __tablename__ = "material_reference"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    material_code = Column(String(30), unique=True, nullable=False, index=True)
    material_name = Column(String(60), nullable=False)
    recyclability_level = Column(
        SAEnum(RecoverabilityLevel, name="material_recyclability_enum"),
        default=RecoverabilityLevel.HIGH,
        nullable=False,
    )
    base_recyclability = Column(Numeric(5, 2), nullable=False)  # 0 to 100
    default_value_min_per_kg = Column(Numeric(8, 2), nullable=False)  # in INR (₹)
    default_value_max_per_kg = Column(Numeric(8, 2), nullable=False)  # in INR (₹)
    standard_pathway = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self) -> str:
        return (
            f"<MaterialReference code='{self.material_code}' "
            f"range=₹{self.default_value_min_per_kg}-{self.default_value_max_per_kg}>"
        )


class Hotspot(Base):
    __tablename__ = "hotspots"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    cluster_identifier = Column(String(50), nullable=False, index=True)
    centroid_lat = Column(Numeric(10, 7), nullable=False)
    centroid_lng = Column(Numeric(10, 7), nullable=False)
    report_count = Column(Integer, nullable=False, default=0)
    total_quantity_kg = Column(Numeric(10, 2), nullable=False, default=0.00)
    primary_waste_type = Column(String(50), nullable=False)
    severity_score = Column(Numeric(5, 2), nullable=False, default=0.00)
    radius_meters = Column(Numeric(8, 2), nullable=True)
    generated_at = Column(DateTime, server_default=func.now(), nullable=False, index=True)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    __table_args__ = (Index("ix_hotspots_lat_lng", "centroid_lat", "centroid_lng"),)

    def __repr__(self) -> str:
        return (
            f"<Hotspot id={self.id} cluster='{self.cluster_identifier}' "
            f"cnt={self.report_count} severity={self.severity_score}>"
        )


class Forecast(Base):
    __tablename__ = "forecasts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    target_metric = Column(String(50), nullable=False, index=True)
    horizon_label = Column(String(30), nullable=False)
    forecast_date = Column(Date, nullable=False, index=True)
    predicted_value = Column(Numeric(10, 2), nullable=False)
    lower_bound = Column(Numeric(10, 2), nullable=False)
    upper_bound = Column(Numeric(10, 2), nullable=False)
    mae_score = Column(Numeric(8, 4), nullable=True)
    rmse_score = Column(Numeric(8, 4), nullable=True)
    model_type = Column(String(50), default="ridge_regression", nullable=False)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self) -> str:
        return (
            f"<Forecast id={self.id} metric='{self.target_metric}' "
            f"date={self.forecast_date} pred={self.predicted_value}>"
        )


class Recommendation(Base):
    __tablename__ = "recommendations"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String(100), nullable=False)
    category = Column(String(50), nullable=False, index=True)  # INFRASTRUCTURE, LOGISTICS, CAMPAIGN
    description = Column(Text, nullable=False)
    impact_level = Column(
        SAEnum(ImpactLevel, name="recommendation_impact_enum"),
        default=ImpactLevel.MEDIUM,
        nullable=False,
    )
    target_audience = Column(String(50), default="Facility Manager", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self) -> str:
        return f"<Recommendation id={self.id} title='{self.title}' impact='{self.impact_level}'>"
