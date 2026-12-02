"""
WasteLense0.1 — FastAPI Application Entry Point

Intelligent Waste-to-Value Analytics and Circular Resource Recovery
Decision Support System.

Presidency University, Bengaluru — BCA Final-Year Mini Project.
"""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import OperationalError

from backend.app.core.config import settings
from backend.app.api.v1.router import api_router

logger = logging.getLogger("wastelense")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle events."""
    # --- STARTUP ---
    logger.info("WasteLense0.1 starting up...")

    # Ensure uploads directory exists
    uploads_path = Path(settings.UPLOAD_DIR)
    uploads_path.mkdir(parents=True, exist_ok=True)
    logger.info(f"Uploads directory ready: {uploads_path.resolve()}")

    # Pre-warm YOLO detector once at startup (singleton pattern)
    try:
        from backend.app.services.vision_service import get_yolo_detector
        detector = get_yolo_detector()
        detector.load_model()
        logger.info(f"YOLO detector initialized: version={detector.model_version}")
    except Exception as e:
        logger.warning(f"Could not initialize YOLO detector at startup: {e}")

    yield

    # --- SHUTDOWN ---
    logger.info("WasteLense0.1 shutting down...")


def create_application() -> FastAPI:
    """Factory function to create and configure the FastAPI application."""
    app = FastAPI(
        title="WasteLense0.1 API",
        description=(
            "Intelligent Waste-to-Value Analytics and Circular Resource Recovery "
            "Decision Support System. Connects waste classification, collection "
            "monitoring, and volume forecasting into a unified circular economy pipeline."
        ),
        version="0.1.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    # CORS middleware for React dev server
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Mount uploads as static files for image serving
    uploads_path = Path(settings.UPLOAD_DIR)
    uploads_path.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=str(uploads_path)), name="uploads")

    # Include the v1 API router
    app.include_router(api_router, prefix=settings.API_V1_STR)

    @app.get("/", tags=["Root"])
    async def root():
        return {
            "project": settings.PROJECT_NAME,
            "version": "0.1.0",
            "description": "Intelligent Waste-to-Value Analytics & Circular Resource Recovery DSS",
            "docs": "/docs",
            "api_base": settings.API_V1_STR,
        }

    @app.exception_handler(OperationalError)
    async def db_operational_error_handler(request: Request, exc: OperationalError):
        logger.error(f"Database connection error on {request.url.path}: {exc}")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "detail": (
                    "MySQL database connection failed. Please update DB_PASSWORD in .env, "
                    "ensure database 'wastelense0_1' exists, and run 'alembic -c backend/alembic.ini upgrade head'."
                )
            },
        )

    @app.get("/health", tags=["Health"])
    async def health_check():
        return {"status": "healthy", "project": settings.PROJECT_NAME}

    return app


# Configure logging
logging.basicConfig(
    level=logging.INFO if settings.DEBUG else logging.WARNING,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)

app = create_application()
