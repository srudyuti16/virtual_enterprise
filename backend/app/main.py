import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import Depends, FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db, engine
from app.routers import (
    agents,
    auth,
    command_center,
    communication,
    enterprises,
    intelligence,
    memory,
    orchestration,
    organizations,
    realtime,
    tasks,
    virtual_hq,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan context manager for startup and shutdown routines."""
    # Startup actions (e.g. connection pool validation)
    yield
    # Shutdown actions
    await engine.dispose()


app = FastAPI(
    title="Virtual Enterprise OS (VEOS) API",
    description="Autonomous Multi-Agent Enterprise Management Platform Backend",
    version="0.1.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

# CORS Middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Domain Routers
app.include_router(auth.router)
app.include_router(enterprises.router)
app.include_router(intelligence.router)
app.include_router(organizations.router)
app.include_router(agents.router)
app.include_router(tasks.router)
app.include_router(orchestration.router)
app.include_router(memory.router)
app.include_router(communication.router)
app.include_router(command_center.router)
app.include_router(virtual_hq.router)
app.include_router(realtime.router)


@app.get("/", tags=["Root"])
async def root() -> Dict[str, Any]:
    """Root endpoint providing service metadata."""
    return {
        "app": "Virtual Enterprise OS (VEOS)",
        "version": "0.1.0",
        "status": "online",
        "docs": "/api/docs",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/health", tags=["Health"])
async def health_check(db: AsyncSession = Depends(get_db)) -> JSONResponse:
    """Comprehensive health check endpoint verifying database connectivity and system status."""
    start_time = time.perf_counter()
    db_connected = False
    db_error = None

    try:
        # Perform lightweight connectivity probe
        result = await db.execute(text("SELECT 1"))
        if result.scalar() == 1:
            db_connected = True
    except Exception as exc:
        db_error = str(exc)
        db_connected = False

    latency_ms = round((time.perf_counter() - start_time) * 1000, 2)

    overall_status = "healthy" if db_connected else "degraded"
    status_code = status.HTTP_200_OK if db_connected else status.HTTP_503_SERVICE_UNAVAILABLE

    payload = {
        "status": overall_status,
        "app": "Virtual Enterprise OS",
        "version": "0.1.0",
        "environment": settings.APP_ENV,
        "database": {
            "status": "connected" if db_connected else "disconnected",
            "latency_ms": latency_ms,
            "error": db_error,
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    return JSONResponse(status_code=status_code, content=payload)
