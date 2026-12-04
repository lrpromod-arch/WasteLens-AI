"""
WasteLens 0.1 — FastAPI Application Entry Point

Intelligent Waste-to-Value Analytics and Circular Resource Recovery
Decision Support System.

Presidency University, Bengaluru — BCA Final-Year Mini Project.
"""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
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
    logger.info("WasteLens 0.1 starting up...")

    # Ensure uploads directory exists
    uploads_path = Path(settings.UPLOAD_DIR)
    uploads_path.mkdir(parents=True, exist_ok=True)
    logger.info("Uploads directory ready")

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
    logger.info("WasteLens 0.1 shutting down...")


def create_application() -> FastAPI:
    """Factory function to create and configure the FastAPI application."""
    app = FastAPI(
        title="WasteLens 0.1 API",
        description=(
            "Intelligent Waste-to-Value Analytics and Circular Resource Recovery "
            "Decision Support System. Connects waste classification, collection "
            "monitoring, and volume forecasting into a unified circular economy pipeline."
        ),
        version="0.1.0",
        docs_url="/docs" if settings.ENABLE_API_DOCS and settings.ENVIRONMENT.lower() != "production" else None,
        redoc_url="/redoc" if settings.ENABLE_API_DOCS and settings.ENVIRONMENT.lower() != "production" else None,
        openapi_url="/openapi.json"
        if settings.ENABLE_API_DOCS and settings.ENVIRONMENT.lower() != "production"
        else None,
        lifespan=lifespan,
    )

    # CORS middleware for React dev server
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_host_list)

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)")
        if settings.ENVIRONMENT.lower() == "production":
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response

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
            "docs": "/docs" if settings.ENABLE_API_DOCS and settings.ENVIRONMENT.lower() != "production" else None,
            "api_base": settings.API_V1_STR,
        }

    @app.exception_handler(OperationalError)
    async def db_operational_error_handler(request: Request, exc: OperationalError):
        logger.error("Database connection error on path=%s type=%s", request.url.path, type(exc).__name__)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"detail": "Database service temporarily unavailable."},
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
