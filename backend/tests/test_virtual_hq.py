import uuid
import pytest
from httpx import AsyncClient
from fastapi import status
from sqlalchemy.ext.asyncio import AsyncSession

from app.infrastructure.llm.factory import set_llm_provider
from tests.test_agent_management_system import SmartAgentTestLLMProvider


@pytest.fixture(autouse=True)
def setup_mock_llm():
    mock = SmartAgentTestLLMProvider()
    set_llm_provider(mock)
    yield mock


async def _bootstrap_enterprise_for_hq(client: AsyncClient, email: str = "hq_founder@example.com"):
    # 1. Register & login founder
    reg = (await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!Secure", "full_name": "HQ Founder"},
    )).json()
    token = reg["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create enterprise
    biz = (await client.post(
        "/api/v1/enterprises",
        headers=headers,
        json={
            "name": "Isometric Enterprises",
            "description": "Multi-agent autonomous enterprise.",
            "stage": "GROWTH",
            "industry": "Technology",
            "mission_statement": "Autonomous multi-agent isometric operations.",
        },
    )).json()
    ent_id = biz["id"]

    # 3. Generate Blueprint & Organization
    bp = (await client.post(f"/api/v1/enterprises/{ent_id}/analyses/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{ent_id}/analyses/{bp['id']}/approve", headers=headers, json={})

    org = (await client.post(f"/api/v1/enterprises/{ent_id}/organizations/generate", headers=headers, json={})).json()
    await client.post(
        f"/api/v1/enterprises/{ent_id}/organizations/{org['id']}/approve",
        headers=headers,
        json={"sync_to_departments": True},
    )

    # 4. Instantiate Agents
    prov = (await client.post(f"/api/v1/enterprises/{ent_id}/agents/provision", headers=headers, json={})).json()
    agents = prov if isinstance(prov, list) else prov.get("created_agents", [])

    return ent_id, headers, agents


@pytest.mark.asyncio
async def test_get_virtual_hq_state(client: AsyncClient, db_session: AsyncSession):
    ent_id, headers, agents = await _bootstrap_enterprise_for_hq(client, "ceo_hq@example.com")

    # Fetch Virtual HQ layout and state
    resp = await client.get(f"/api/v1/enterprises/{ent_id}/virtual-hq", headers=headers)
    assert resp.status_code == status.HTTP_200_OK
    data = resp.json()

    assert data["enterprise_id"] == ent_id
    assert data["enterprise_name"] == "Isometric Enterprises"

    # Verify standard rooms: Central Plaza and Boardroom
    room_ids = [r["id"] for r in data["rooms"]]
    assert "room_central_plaza" in room_ids
    assert "room_boardroom" in room_ids

    # Verify dynamic department wings exist
    dept_rooms = [r for r in data["rooms"] if r["room_type"] == "DEPARTMENT_OFFICE"]
    assert len(dept_rooms) >= 1

    # Verify workstations exist
    assert len(data["workstations"]) > 0
    ws = data["workstations"][0]
    assert "grid_x" in ws and "grid_y" in ws
    assert ws["room_id"] is not None

    # Verify agents are positioned in the virtual HQ
    assert len(data["agents"]) > 0
    agent = data["agents"][0]
    assert "name" in agent
    assert "callsign" in agent
    assert "room_id" in agent
    assert "grid_x" in agent and "grid_y" in agent
    assert agent["status"] in ["IDLE", "ACTIVE", "PAUSED", "REASONING", "TERMINATED"]


@pytest.mark.asyncio
async def test_agent_relocation_for_reasoning_status(client: AsyncClient, db_session: AsyncSession):
    from sqlalchemy import select
    from app.models import Agent, AgentStatusEnum

    ent_id, headers, agents = await _bootstrap_enterprise_for_hq(client, "meeting_founder@example.com")
    assert len(agents) > 0
    test_agent_id = uuid.UUID(agents[0]["id"])

    # Transition agent status to REASONING directly in db
    stmt = select(Agent).where(Agent.id == test_agent_id)
    agent_obj = (await db_session.execute(stmt)).scalar_one()
    agent_obj.status = AgentStatusEnum.REASONING
    await db_session.commit()

    # Virtual HQ state should place this reasoning agent in the Executive Boardroom!
    hq_resp = await client.get(f"/api/v1/enterprises/{ent_id}/virtual-hq", headers=headers)
    assert hq_resp.status_code == status.HTTP_200_OK
    hq_data = hq_resp.json()

    reasoning_agent = next((a for a in hq_data["agents"] if a["agent_id"] == str(test_agent_id)), None)
    assert reasoning_agent is not None
    assert reasoning_agent["room_id"] == "room_boardroom"
    assert reasoning_agent["status"] == "REASONING"


@pytest.mark.asyncio
async def test_move_agent_to_room(client: AsyncClient, db_session: AsyncSession):
    ent_id, headers, agents = await _bootstrap_enterprise_for_hq(client, "movement_founder@example.com")
    agent_id = agents[0]["id"]

    # Command agent to move to Executive Boardroom
    move_resp = await client.post(
        f"/api/v1/enterprises/{ent_id}/virtual-hq/agents/{agent_id}/move",
        json={"target_room_id": "room_boardroom"},
        headers=headers,
    )
    assert move_resp.status_code == status.HTTP_200_OK
    move_data = move_resp.json()
    assert move_data["agent_id"] == agent_id
    assert move_data["target_room_id"] == "room_boardroom"
    assert move_data["target_grid_x"] == 14
    assert move_data["target_grid_y"] == 4
    assert move_data["status"] == "MOVING"


@pytest.mark.asyncio
async def test_virtual_hq_ownership_isolation(client: AsyncClient, db_session: AsyncSession):
    # Setup owner enterprise
    ent_id, headers1, _ = await _bootstrap_enterprise_for_hq(client, "owner_hq@example.com")

    # Setup stranger user
    reg2 = (await client.post(
        "/api/v1/auth/register",
        json={"email": "stranger_hq@example.com", "password": "Password123!Secure", "full_name": "Stranger"},
    )).json()
    headers2 = {"Authorization": f"Bearer {reg2['access_token']}"}

    # Stranger tries to inspect owner's Virtual HQ
    forbidden_resp = await client.get(f"/api/v1/enterprises/{ent_id}/virtual-hq", headers=headers2)
    assert forbidden_resp.status_code == status.HTTP_403_FORBIDDEN
