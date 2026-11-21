import uuid
import pytest
from httpx import AsyncClient
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.infrastructure.llm.factory import set_llm_provider
from app.infrastructure.llm.mock import MockLLMProvider
from app.models import Agent, AgentStatusEnum, Department, DepartmentRole
from tests.test_business_intelligence import SAMPLE_VALID_BLUEPRINT
from tests.test_organization_generator import VALID_ORG_PAYLOAD


class SmartAgentTestLLMProvider(MockLLMProvider):
    async def generate_json(self, prompt: str, system_prompt=None, model=None, temperature=0.2):
        if system_prompt and "Organizational Architect" in system_prompt:
            return VALID_ORG_PAYLOAD
        return SAMPLE_VALID_BLUEPRINT


@pytest.fixture(autouse=True)
def setup_agent_test_mock_llm():
    mock = SmartAgentTestLLMProvider()
    set_llm_provider(mock)
    yield mock


async def _create_approved_org_enterprise(client: AsyncClient, email: str) -> tuple[dict, str, dict]:
    """Helper to bootstrap an enterprise with approved blueprint and organization hierarchy."""
    reg = (await client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "Password123!Secure",
        "full_name": "Dr. Aris Thorne",
    })).json()
    token = reg["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    biz = (await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Aether Dynamics AI",
        "description": "Autonomous aerial drone swarms for critical infrastructure inspection.",
        "stage": "MVP",
        "industry": "Autonomous Robotics / Computer Vision",
        "mission_statement": "Eliminate human danger in high-voltage and infrastructure inspection.",
    })).json()
    biz_id = biz["id"]

    # 1. Blueprint
    bp = (await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/analyses/{bp['id']}/approve", headers=headers, json={})

    # 2. Org Hierarchy
    org = (await client.post(f"/api/v1/enterprises/{biz_id}/organizations/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/organizations/{org['id']}/approve", headers=headers, json={"sync_to_departments": True})

    return biz, token, headers


@pytest.mark.asyncio
async def test_provision_agents_from_approved_org(client: AsyncClient, db_session: AsyncSession):
    """Verify converting an approved organizational hierarchy into networked persistent AI agent instances."""
    biz, token, headers = await _create_approved_org_enterprise(client, "provision_founder@veos.dev")
    biz_id = biz["id"]

    # Provision all agents
    prov_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/provision",
        headers=headers,
        json={"default_model": "llama3.1:latest", "default_provider": "ollama"},
    )
    assert prov_res.status_code == status.HTTP_201_CREATED
    agents_summary = prov_res.json()
    assert len(agents_summary) == 4  # CEO, CTO, HEAD_OF_GROWTH, SENIOR_BACKEND_ENG

    callsigns = [a["callsign"] for a in agents_summary]
    assert "CEO" in callsigns
    assert "CTO" in callsigns
    assert "HEAD_OF_GROWTH" in callsigns
    assert "SENIOR_BACKEND_ENG" in callsigns

    # Verify database persistence
    stmt = select(Agent).where(Agent.enterprise_id == uuid.UUID(biz_id))
    db_agents = (await db_session.execute(stmt)).scalars().all()
    assert len(db_agents) == 4

    agent_by_callsign = {a.callsign: a for a in db_agents}
    ceo = agent_by_callsign["CEO"]
    cto = agent_by_callsign["CTO"]
    eng = agent_by_callsign["SENIOR_BACKEND_ENG"]

    # Topological reporting relationship verification
    assert ceo.supervisor_agent_id is None
    assert cto.supervisor_agent_id == ceo.id
    assert eng.supervisor_agent_id == cto.id

    # Verify system instructions synthesis
    assert "Aether Dynamics AI" in cto.system_prompt
    assert "System architecture" in cto.system_prompt
    assert "API Latency P99" in cto.system_prompt
    assert cto.status == AgentStatusEnum.IDLE

    # Verify memory reference namespace
    assert cto.memory_reference.startswith("agent_")
    assert cto.memory_reference.endswith("_mem")

    # Verify tool access and permissions
    assert "file_reader" in cto.tool_access["allowed_tools"]
    assert "shell_exec" in cto.tool_access["denied_tools"]
    assert cto.scoped_permissions["approval_threshold_usd"] == 500.0  # Executive


@pytest.mark.asyncio
async def test_manual_single_agent_creation_and_directory(client: AsyncClient, db_session: AsyncSession):
    """Verify manual single agent instantiation and query via agent directory."""
    biz, token, headers = await _create_approved_org_enterprise(client, "manual_agent@veos.dev")
    biz_id = biz["id"]

    # Provision initial org
    await client.post(f"/api/v1/enterprises/{biz_id}/agents/provision", headers=headers, json={})

    # Fetch Core Eng department and role
    stmt_dept = select(Department).where(Department.enterprise_id == uuid.UUID(biz_id), Department.code == "CORE_ENG")
    dept = (await db_session.execute(stmt_dept)).scalar_one()

    stmt_role = select(DepartmentRole).where(DepartmentRole.department_id == dept.id)
    roles = (await db_session.execute(stmt_role)).scalars().all()
    target_role = roles[0]

    stmt_ceo = select(Agent).where(Agent.enterprise_id == uuid.UUID(biz_id), Agent.callsign == "CEO")
    ceo = (await db_session.execute(stmt_ceo)).scalar_one()

    # Create new specialized agent manually
    create_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/agents",
        headers=headers,
        json={
            "department_id": str(dept.id),
            "role_id": str(target_role.id),
            "supervisor_agent_id": str(ceo.id),
            "name": "Kaelen Security",
            "callsign": "CHIEF_INFO_SEC",
            "capabilities": ["Penetration Testing", "Threat Modeling", "Audit Logging"],
            "tool_access": {
                "allowed_tools": ["vulnerability_scanner", "auth_audit"],
                "denied_tools": ["shell_exec", "raw_sql"],
            },
            "scoped_permissions": {
                "approval_threshold_usd": 300.0,
                "max_daily_budget_usd": 600.0,
                "can_delegate_tasks": False,
                "requires_founder_approval": True,
            },
            "kpis": ["Zero critical CVEs in production", "Sub-hour breach containment"],
        },
    )
    assert create_res.status_code == status.HTTP_201_CREATED
    data = create_res.json()
    assert data["name"] == "Kaelen Security"
    assert data["callsign"] == "CHIEF_INFO_SEC"
    assert data["supervisor"]["id"] == str(ceo.id)
    assert data["status"] == "CREATED"
    assert data["scoped_permissions"]["requires_founder_approval"] is True

    # Query directory with filter
    list_res = await client.get(
        f"/api/v1/enterprises/{biz_id}/agents?department_id={dept.id}&search=Kaelen",
        headers=headers,
    )
    assert list_res.status_code == status.HTTP_200_OK
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["callsign"] == "CHIEF_INFO_SEC"


@pytest.mark.asyncio
async def test_agent_configuration_updates_and_cycle_prevention(client: AsyncClient, db_session: AsyncSession):
    """Verify configuration manager updates, tool blacklist precedence, and cycle prevention."""
    biz, token, headers = await _create_approved_org_enterprise(client, "config_mgr@veos.dev")
    biz_id = biz["id"]

    await client.post(f"/api/v1/enterprises/{biz_id}/agents/provision", headers=headers, json={})

    stmt_ceo = select(Agent).where(Agent.enterprise_id == uuid.UUID(biz_id), Agent.callsign == "CEO")
    ceo = (await db_session.execute(stmt_ceo)).scalar_one()

    stmt_cto = select(Agent).where(Agent.enterprise_id == uuid.UUID(biz_id), Agent.callsign == "CTO")
    cto = (await db_session.execute(stmt_cto)).scalar_one()

    # 1. Update CTO configuration
    patch_res = await client.patch(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}",
        headers=headers,
        json={
            "system_prompt": "Updated master technical architect prompt with zero-trust directives.",
            "tool_access": {
                "allowed_tools": ["file_reader", "code_eval", "db_drop"],  # db_drop is also denied
                "denied_tools": ["db_drop", "shell_exec"],
            },
            "scoped_permissions": {
                "approval_threshold_usd": 750.0,
                "max_daily_budget_usd": 1500.0,
                "can_delegate_tasks": True,
                "requires_founder_approval": False,
            },
        },
    )
    assert patch_res.status_code == status.HTTP_200_OK
    data = patch_res.json()
    assert data["system_prompt"] == "Updated master technical architect prompt with zero-trust directives."
    assert "db_drop" not in data["tool_access"]["allowed_tools"]  # Precedence enforced
    assert "db_drop" in data["tool_access"]["denied_tools"]
    assert data["scoped_permissions"]["approval_threshold_usd"] == 750.0

    # 2. Attempt circular reporting relationship: CEO -> CTO (while CTO -> CEO)
    cycle_res = await client.patch(
        f"/api/v1/enterprises/{biz_id}/agents/{ceo.id}",
        headers=headers,
        json={"supervisor_agent_id": str(cto.id)},
    )
    assert cycle_res.status_code == status.HTTP_400_BAD_REQUEST
    assert "Circular reporting" in cycle_res.json()["detail"]

    # 3. Attempt self-reporting
    self_res = await client.patch(
        f"/api/v1/enterprises/{biz_id}/agents/{ceo.id}",
        headers=headers,
        json={"supervisor_agent_id": str(ceo.id)},
    )
    assert self_res.status_code == status.HTTP_400_BAD_REQUEST
    assert "cannot report to itself" in self_res.json()["detail"]


@pytest.mark.asyncio
async def test_agent_lifecycle_state_machine_and_audit_history(client: AsyncClient, db_session: AsyncSession):
    """Verify lifecycle manager transitions, invalid transition protections, and audit logging."""
    biz, token, headers = await _create_approved_org_enterprise(client, "lifecycle@veos.dev")
    biz_id = biz["id"]

    await client.post(f"/api/v1/enterprises/{biz_id}/agents/provision", headers=headers, json={})

    stmt_cto = select(Agent).where(Agent.enterprise_id == uuid.UUID(biz_id), Agent.callsign == "CTO")
    cto = (await db_session.execute(stmt_cto)).scalar_one()

    # Initially IDLE
    assert cto.status == AgentStatusEnum.IDLE

    # 1. Pause Agent
    pause_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/lifecycle",
        headers=headers,
        json={"action": "pause", "reason": "Routine system upgrade window"},
    )
    assert pause_res.status_code == status.HTTP_200_OK
    assert pause_res.json()["status"] == "PAUSED"

    # Attempting to pause again should fail
    dup_pause = await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/lifecycle",
        headers=headers,
        json={"action": "pause"},
    )
    assert dup_pause.status_code == status.HTTP_400_BAD_REQUEST
    assert "already paused" in dup_pause.json()["detail"]

    # 2. Resume Agent
    resume_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/lifecycle",
        headers=headers,
        json={"action": "resume", "reason": "System maintenance concluded"},
    )
    assert resume_res.status_code == status.HTTP_200_OK
    assert resume_res.json()["status"] == "IDLE"

    # 3. Terminate Agent
    term_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/lifecycle",
        headers=headers,
        json={"action": "terminate", "reason": "Department restructuring"},
    )
    assert term_res.status_code == status.HTTP_200_OK
    assert term_res.json()["status"] == "TERMINATED"
    assert term_res.json()["is_active"] is False

    # Cannot pause a terminated agent
    bad_pause = await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/lifecycle",
        headers=headers,
        json={"action": "pause"},
    )
    assert bad_pause.status_code == status.HTTP_400_BAD_REQUEST
    assert "Cannot pause a terminated agent" in bad_pause.json()["detail"]

    # 4. Recommission Agent
    recom_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/lifecycle",
        headers=headers,
        json={"action": "recommission", "reason": "Re-activated under new mandate"},
    )
    assert recom_res.status_code == status.HTTP_200_OK
    assert recom_res.json()["status"] == "IDLE"
    assert recom_res.json()["is_active"] is True

    # Verify audit history
    history = recom_res.json()["lifecycle_history"]
    assert len(history) >= 4
    actions = [h["action"] for h in history]
    assert "PAUSE" in actions
    assert "RESUME" in actions
    assert "TERMINATE" in actions
    assert "RECOMMISSION" in actions


@pytest.mark.asyncio
async def test_shared_runtime_context_loader_and_guardrails(client: AsyncClient, db_session: AsyncSession):
    """Verify shared runtime execution context loader without spawning OS processes."""
    biz, token, headers = await _create_approved_org_enterprise(client, "runtime_test@veos.dev")
    biz_id = biz["id"]

    await client.post(f"/api/v1/enterprises/{biz_id}/agents/provision", headers=headers, json={})

    stmt_cto = select(Agent).where(Agent.enterprise_id == uuid.UUID(biz_id), Agent.callsign == "CTO")
    cto = (await db_session.execute(stmt_cto)).scalar_one()

    # Load runtime context
    runtime_res = await client.get(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/runtime-config",
        headers=headers,
    )
    assert runtime_res.status_code == status.HTTP_200_OK
    cfg = runtime_res.json()
    assert cfg["agent_id"] == str(cto.id)
    assert cfg["callsign"] == "CTO"
    assert cfg["memory_reference"] == cto.memory_reference
    assert "file_reader" in cfg["allowed_tools"]
    assert "shell_exec" in cfg["denied_tools"]

    # Pause agent and verify runtime blocks execution
    await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/lifecycle",
        headers=headers,
        json={"action": "pause"},
    )

    blocked_res = await client.get(
        f"/api/v1/enterprises/{biz_id}/agents/{cto.id}/runtime-config",
        headers=headers,
    )
    assert blocked_res.status_code == status.HTTP_400_BAD_REQUEST
    assert "PAUSED" in blocked_res.json()["detail"]


@pytest.mark.asyncio
async def test_agent_management_ownership_isolation(client: AsyncClient, db_session: AsyncSession):
    """Verify competitor founder cannot access, provision, or mutate another enterprise's agents."""
    biz_a, _, headers_a = await _create_approved_org_enterprise(client, "founder_a@veos.dev")
    biz_b, _, headers_b = await _create_approved_org_enterprise(client, "founder_b@veos.dev")

    # Founder A provisions agents
    prov_a = (await client.post(f"/api/v1/enterprises/{biz_a['id']}/agents/provision", headers=headers_a, json={})).json()
    agent_a_id = prov_a[0]["id"]

    # Competitor Founder B attempts to view Founder A's agents
    intrude_list = await client.get(f"/api/v1/enterprises/{biz_a['id']}/agents", headers=headers_b)
    assert intrude_list.status_code == status.HTTP_403_FORBIDDEN

    # Competitor Founder B attempts to modify Founder A's agent
    intrude_patch = await client.patch(
        f"/api/v1/enterprises/{biz_a['id']}/agents/{agent_a_id}",
        headers=headers_b,
        json={"name": "Compromised Agent"},
    )
    assert intrude_patch.status_code == status.HTTP_403_FORBIDDEN

    # Competitor Founder B attempts to terminate Founder A's agent
    intrude_term = await client.post(
        f"/api/v1/enterprises/{biz_a['id']}/agents/{agent_a_id}/lifecycle",
        headers=headers_b,
        json={"action": "terminate"},
    )
    assert intrude_term.status_code == status.HTTP_403_FORBIDDEN
