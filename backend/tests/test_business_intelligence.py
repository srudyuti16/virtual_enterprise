import uuid
import pytest
from httpx import AsyncClient
from fastapi import status
from unittest.mock import AsyncMock, patch

from app.infrastructure.llm.base import LLMConnectionError
from app.infrastructure.llm.factory import set_llm_provider
from app.infrastructure.llm.mock import MockLLMProvider
from app.models import AnalysisStatusEnum, BusinessAnalysis


SAMPLE_VALID_BLUEPRINT = {
    "industry": "Autonomous Maritime Logistics",
    "business_model": "Usage-Based Autonomous Vessel Freight API",
    "target_audience": [
        "Global Shipping Line Operators",
        "Port Authority Logistics Coordinators",
        "Freight Forwarding Conglomerates",
    ],
    "strategic_objectives": [
        "Deploy first 3 autonomous vessel route pilots",
        "Obtain IMO Maritime Safety Certification",
        "Achieve zero navigational safety incidents in 10,000 nautical miles",
    ],
    "executive_summary": (
        "An autonomous shipping logistics network leveraging AI navigation and automated port clearance "
        "to decrease maritime transport overhead by 40%."
    ),
    "required_departments": [
        {
            "code": "AUTONOMOUS_NAV",
            "name": "Autonomous Navigation & Telemetry",
            "rationale": "Deep ocean path planning, collision avoidance, and sensor fusion algorithms.",
            "suggested_roles": ["Lead Robotics Perception Engineer", "Oceanographic Systems Lead"],
            "priority": "CRITICAL",
            "key_responsibilities": ["Train visual-inertial odometry models", "Deploy edge compute to vessels"],
        },
        {
            "code": "MARITIME_REG",
            "name": "Maritime Regulatory & Port Compliance",
            "rationale": "International maritime treaties require continuous real-time port authority reporting.",
            "suggested_roles": ["Chief Maritime Legal Officer", "Port Operations Coordinator"],
            "priority": "CRITICAL",
            "key_responsibilities": ["Interface with International Maritime Organization", "Secure port entry permits"],
        },
    ],
    "operational_capabilities": [
        {
            "name": "Real-Time Sensor Fusion & Collision Avoidance",
            "description": "LIDAR, radar, and satellite telemetry fusion on vessel edge hardware.",
            "priority": "CRITICAL",
            "owning_department_code": "AUTONOMOUS_NAV",
        },
    ],
    "dependencies": [
        {
            "capability_or_department": "AUTONOMOUS_NAV",
            "depends_on": "MARITIME_REG",
            "reason": "Test voyages cannot initiate without IMO experimental permits.",
        },
    ],
    "assumptions_and_uncertainties": [
        {
            "type": "RISK",
            "description": "Adverse weather satellite link loss during mid-ocean transit.",
            "impact": "HIGH",
            "mitigation_strategy": "Implement fully autonomous dead-reckoning fail-safe modes.",
        },
    ],
}


@pytest.fixture(autouse=True)
def setup_mock_llm():
    """Ensure tests run with MockLLMProvider by default."""
    mock = MockLLMProvider(canned_response=SAMPLE_VALID_BLUEPRINT)
    set_llm_provider(mock)
    yield mock


@pytest.mark.asyncio
async def test_generate_business_blueprint_success(client: AsyncClient):
    """Verify that the BI engine decomposes a business description into a structured blueprint."""
    # 1. Register founder and create business
    reg = await client.post("/api/v1/auth/register", json={
        "email": "maritime_founder@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Captain Ray Vance",
    })
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    biz_res = await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Nautilus Autonomous Cargo",
        "industry": "Maritime Logistics",
        "stage": "MVP",
        "description": "Building autonomous container vessels for trans-Pacific commercial shipping routes.",
        "goals": ["Build 1:10 scale prototype", "Sign letters of intent with carriers"],
    })
    biz_id = biz_res.json()["id"]

    # 2. Trigger Business Intelligence Blueprint Generation
    gen_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/analyses/generate",
        headers=headers,
        json={"business_description": "Building autonomous container vessels with edge sensor fusion and automated port clearance."},
    )
    assert gen_res.status_code == status.HTTP_201_CREATED
    data = gen_res.json()

    assert data["enterprise_id"] == biz_id
    assert data["version"] == 1
    assert data["status"] == "GENERATED"
    assert data["blueprint_data"]["industry"] == "Autonomous Maritime Logistics"
    assert data["blueprint_data"]["business_model"] == "Usage-Based Autonomous Vessel Freight API"
    assert len(data["blueprint_data"]["required_departments"]) == 2
    assert data["blueprint_data"]["required_departments"][0]["code"] == "AUTONOMOUS_NAV"
    assert len(data["blueprint_data"]["operational_capabilities"]) == 1
    assert len(data["blueprint_data"]["dependencies"]) == 1
    assert len(data["blueprint_data"]["assumptions_and_uncertainties"]) == 1


@pytest.mark.asyncio
async def test_blueprint_analysis_versioning(client: AsyncClient):
    """Verify that multiple analysis runs create incremental versions (v1, v2)."""
    reg = await client.post("/api/v1/auth/register", json={
        "email": "version_founder@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Dr. Vera Chen",
    })
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    biz_res = await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Aether BioSensors",
        "description": "Continuous non-invasive molecular health monitors.",
    })
    biz_id = biz_res.json()["id"]

    # Run 1 -> Version 1
    v1_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/analyses/generate",
        headers=headers,
        json={},
    )
    assert v1_res.status_code == status.HTTP_201_CREATED
    assert v1_res.json()["version"] == 1

    # Run 2 -> Version 2
    v2_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/analyses/generate",
        headers=headers,
        json={"business_description": "Refined focus: clinical trial bio-monitoring for oncology drugs."},
    )
    assert v2_res.status_code == status.HTTP_201_CREATED
    assert v2_res.json()["version"] == 2

    # List analyses -> Both v2 and v1 are returned
    list_res = await client.get(f"/api/v1/enterprises/{biz_id}/analyses", headers=headers)
    assert list_res.status_code == status.HTTP_200_OK
    versions = [a["version"] for a in list_res.json()]
    assert versions == [2, 1]


@pytest.mark.asyncio
async def test_editable_founder_modifications_and_approval_flow(client: AsyncClient):
    """Verify that a founder can edit blueprint fields before approval, and approving supersedes older versions."""
    reg = await client.post("/api/v1/auth/register", json={
        "email": "approval_founder@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Liam Scott",
    })
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    biz_res = await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Solaris Energy",
        "description": "Microgrid load balancer using decentralized energy tokens.",
    })
    biz_id = biz_res.json()["id"]

    # Generate v1
    v1 = (await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})).json()
    v1_id = v1["id"]

    # Founder modifies blueprint fields
    modified_blueprint = dict(v1["blueprint_data"])
    modified_blueprint["executive_summary"] = "FOUNDER MODIFIED: Focused primarily on residential microgrids."
    modified_blueprint["strategic_objectives"].append("Deploy 500 home battery nodes")

    patch_res = await client.patch(
        f"/api/v1/enterprises/{biz_id}/analyses/{v1_id}",
        headers=headers,
        json={"blueprint": modified_blueprint},
    )
    assert patch_res.status_code == status.HTTP_200_OK
    patched_data = patch_res.json()
    assert patched_data["status"] == "MODIFIED"
    assert "FOUNDER MODIFIED" in patched_data["blueprint_data"]["executive_summary"]
    assert "edited_at" in patched_data["founder_modifications"]

    # Approve v1
    approve_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/analyses/{v1_id}/approve",
        headers=headers,
        json={"apply_to_enterprise": True},
    )
    assert approve_res.status_code == status.HTTP_200_OK
    assert approve_res.json()["status"] == "APPROVED"
    assert approve_res.json()["approved_at"] is not None

    # Verify enterprise was updated with approved blueprint metadata
    biz_updated = (await client.get(f"/api/v1/enterprises/{biz_id}", headers=headers)).json()
    assert biz_updated["industry"] == modified_blueprint["industry"]
    assert "Deploy 500 home battery nodes" in biz_updated["goals"]

    # Now generate v2 and approve v2 -> v1 should become SUPERSEDED
    v2 = (await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})).json()
    v2_id = v2["id"]

    await client.post(f"/api/v1/enterprises/{biz_id}/analyses/{v2_id}/approve", headers=headers, json={})

    # Check v1 status
    v1_check = (await client.get(f"/api/v1/enterprises/{biz_id}/analyses/{v1_id}", headers=headers)).json()
    assert v1_check["status"] == "SUPERSEDED"


@pytest.mark.asyncio
async def test_llm_error_handling_and_validation(client: AsyncClient):
    """Verify that LLM connection errors and schema validation failures are cleanly caught and reported."""
    reg = await client.post("/api/v1/auth/register", json={
        "email": "error_founder@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Marcus Aurelius",
    })
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    biz_res = await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Error Diagnostics Corp",
        "description": "Testing error resilience of the LLM pipeline.",
    })
    biz_id = biz_res.json()["id"]

    # 1. Simulate LLM Connection Error (e.g. Ollama service down)
    broken_mock = MockLLMProvider()
    broken_mock.generate_json = AsyncMock(side_effect=LLMConnectionError("Ollama daemon unreachable on port 11434"))
    set_llm_provider(broken_mock)

    err_res = await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})
    assert err_res.status_code == status.HTTP_502_BAD_GATEWAY
    assert "Ollama daemon unreachable" in err_res.json()["detail"]

    # 2. Simulate Malformed / Invalid JSON schema from LLM
    invalid_mock = MockLLMProvider(canned_response={"invalid_key": "missing required fields"})
    set_llm_provider(invalid_mock)

    invalid_res = await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})
    assert invalid_res.status_code == status.HTTP_502_BAD_GATEWAY
    assert "Pydantic schema validation" in invalid_res.json()["detail"]


@pytest.mark.asyncio
async def test_bi_engine_ownership_isolation(client: AsyncClient):
    """Verify that a competitor founder cannot generate, view, edit, or approve another founder's blueprint."""
    # Founder A
    reg_a = await client.post("/api/v1/auth/register", json={
        "email": "founder_alpha@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Founder Alpha",
    })
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    biz_a = (await client.post("/api/v1/enterprises", headers=headers_a, json={
        "name": "Alpha Defense AI",
        "description": "Classified defense analytics and satellite imagery processing.",
    })).json()
    biz_a_id = biz_a["id"]

    analysis_a = (await client.post(f"/api/v1/enterprises/{biz_a_id}/analyses/generate", headers=headers_a, json={})).json()
    analysis_a_id = analysis_a["id"]

    # Founder B (Competitor)
    reg_b = await client.post("/api/v1/auth/register", json={
        "email": "competitor_beta@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Competitor Beta",
    })
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    # Competitor tries to list Founder A's analyses -> 403 Forbidden
    hack_list = await client.get(f"/api/v1/enterprises/{biz_a_id}/analyses", headers=headers_b)
    assert hack_list.status_code == status.HTTP_403_FORBIDDEN

    # Competitor tries to get Founder A's analysis -> 403 Forbidden
    hack_get = await client.get(f"/api/v1/enterprises/{biz_a_id}/analyses/{analysis_a_id}", headers=headers_b)
    assert hack_get.status_code == status.HTTP_403_FORBIDDEN

    # Competitor tries to generate analysis for Founder A's enterprise -> 403 Forbidden
    hack_gen = await client.post(f"/api/v1/enterprises/{biz_a_id}/analyses/generate", headers=headers_b, json={})
    assert hack_gen.status_code == status.HTTP_403_FORBIDDEN

    # Competitor tries to approve Founder A's analysis -> 403 Forbidden
    hack_approve = await client.post(f"/api/v1/enterprises/{biz_a_id}/analyses/{analysis_a_id}/approve", headers=headers_b, json={})
    assert hack_approve.status_code == status.HTTP_403_FORBIDDEN
