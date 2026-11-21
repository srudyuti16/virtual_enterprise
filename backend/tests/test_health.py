import pytest
from httpx import AsyncClient
from unittest.mock import AsyncMock, patch
from fastapi import status
from app.main import app
from app.database import get_db


@pytest.mark.asyncio
async def test_root_endpoint(client: AsyncClient):
    """Verify that root endpoint returns service metadata."""
    response = await client.get("/")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["app"] == "Virtual Enterprise OS (VEOS)"
    assert data["status"] == "online"
    assert "version" in data


@pytest.mark.asyncio
async def test_health_check_healthy(client: AsyncClient):
    """Verify that /api/health reports healthy when the database probe succeeds."""
    response = await client.get("/api/health")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["status"] == "healthy"
    assert data["app"] == "Virtual Enterprise OS"
    assert data["database"]["status"] == "connected"
    assert isinstance(data["database"]["latency_ms"], (int, float))
    assert data["database"]["error"] is None


@pytest.mark.asyncio
async def test_health_check_degraded_when_db_fails(client: AsyncClient):
    """Verify that /api/health reports degraded/503 when the database throws an exception."""
    mock_db = AsyncMock()
    mock_db.execute.side_effect = Exception("Simulated connection timeout")

    async def broken_db():
        yield mock_db

    app.dependency_overrides[get_db] = broken_db

    response = await client.get("/api/health")
    assert response.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    data = response.json()
    assert data["status"] == "degraded"
    assert data["database"]["status"] == "disconnected"
    assert "Simulated connection timeout" in data["database"]["error"]

    app.dependency_overrides.clear()
