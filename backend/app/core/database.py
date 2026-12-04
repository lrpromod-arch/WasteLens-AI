from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from backend.app.core.config import settings

# Configure SQLAlchemy engine with MySQL connection pooling and auto-ping
engine_options = {
    "pool_pre_ping": True,
    "echo": settings.DEBUG,
}
if settings.database_url.startswith("mysql"):
    engine_options.update(
        pool_size=settings.DB_POOL_SIZE,
        max_overflow=settings.DB_MAX_OVERFLOW,
        pool_timeout=settings.DB_POOL_TIMEOUT,
        pool_recycle=settings.DB_POOL_RECYCLE,
    )

engine = create_engine(settings.database_url, **engine_options)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """
    FastAPI dependency yielding a thread-local database session,
    ensuring cleanup and teardown upon request completion.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
