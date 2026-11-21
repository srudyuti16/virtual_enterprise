import uuid
import pytest
from httpx import AsyncClient
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.command_center.schemas import ExecutiveActionType, HealthStatusEnum, OperationalStateEnum
from app.infrastructure.llm.factory import set_llm_provider
from app.infrastructure.llm.mock import MockLLMProvider
from app.models import (
    ActorTypeEnum,
    Agent,
    AgentStatusEnum,
    Project,
    Task,
    TaskPriorityEnum,
    TaskStatusEnum,
)
from tests.test_agent_management_system import SmartAgentTestLLMProvider


class CommandCenterMockLLMProvider(SmartAgentTestLLMProvider):
    async def generate_json(self, prompt: str, system_prompt=None, model=None, temperature=0.2):
        if system_prompt and "command parser" in system_prompt.lower():
            if "create project" in prompt.lower() or "hyperdrive" in prompt.lower():
                return {
                    "action_type": "CREATE_PROJECT",
                    "parameters": {"name": "Project Hyperdrive", "budget": 75000.0},
                    "explanation": "Create strategic project Hyperdrive with $75,000 budget allocation.",
                    "requires_confirmation": False,
                }
            elif "pause" in prompt.lower():
                return {
                    "action_type": "PAUSE_ENTERPRISE",
                    "parameters": {"reason": "Emergency shutdown"},
                    "explanation": "Halt all active autonomous operations company-wide.",
                    "requires_confirmation": True,
                }
        return await super().generate_json(prompt, system_prompt, model, temperature)


@pytest.fixture(autouse=True)
def setup_command_center_mock_llm():
    mock = CommandCenterMockLLMProvider()
    set_llm_provider(mock)
    yield mock


async def _bootstrap_enterprise_for_command_center(client: AsyncClient, email: str):
    """Helper to register user, create enterprise, and provision agents."""
    reg = (await client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "Password123!Secure",
        "full_name": "Executive Founder",
    })).json()
    token = reg["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    biz = (await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "OmniCorp Autonomous",
        "description": "Multi-agent autonomous enterprise.",
        "stage": "GROWTH",
        "industry": "Enterprise Automation",
        "mission_statement": "Autonomous multi-agent operations.",
    })).json()
    biz_id = biz["id"]

    # Blueprint & Org
    bp = (await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/analyses/{bp['id']}/approve", headers=headers, json={})

    org = (await client.post(f"/api/v1/enterprises/{biz_id}/organizations/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/organizations/{org['id']}/approve", headers=headers, json={"sync_to_departments": True})

    prov = (await client.post(f"/api/v1/enterprises/{biz_id}/agents/provision", headers=headers, json={})).json()
    agents = prov if isinstance(prov, list) else prov.get("created_agents", [])

    return biz, token, headers, agents, reg["user"]["id"]


@pytest.mark.asyncio
async def test_executive_overview_authentic_metrics(client: AsyncClient, db_session: AsyncSession):
    """Test computation of authentic business health, workforce stats, project progress, and activity feed."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_for_command_center(
        client, "exec_overview@example.com"
    )
    biz_id = uuid.UUID(biz["id"])
    agent_id = uuid.UUID(agents[0]["id"])
    dept_id = uuid.UUID(agents[0]["department_id"])

    # Seed real projects and tasks
    proj = Project(
        id=uuid.uuid4(),
        enterprise_id=biz_id,
        name="NextGen Core Engine",
        description="High throughput execution runtime",
        budget_allocated=100000.0,
        budget_spent=25000.0,
    )
    t1 = Task(
        id=uuid.uuid4(),
        enterprise_id=biz_id,
        project_id=proj.id,
        department_id=dept_id,
        assigned_agent_id=agent_id,
        created_by_actor_type=ActorTypeEnum.CEO,
        created_by_actor_id=uuid.UUID(user_id),
        title="Setup Async Worker Pool",
        description="Configure worker nodes with asyncio loop.",
        status=TaskStatusEnum.COMPLETED,
        priority=TaskPriorityEnum.HIGH,
    )
    t2 = Task(
        id=uuid.uuid4(),
        enterprise_id=biz_id,
        project_id=proj.id,
        department_id=dept_id,
        assigned_agent_id=agent_id,
        created_by_actor_type=ActorTypeEnum.CEO,
        created_by_actor_id=uuid.UUID(user_id),
        title="Run Invariant Checkers",
        description="Verify architectural invariants across state machine.",
        status=TaskStatusEnum.IN_PROGRESS,
        priority=TaskPriorityEnum.MEDIUM,
    )
    t3 = Task(
        id=uuid.uuid4(),
        enterprise_id=biz_id,
        project_id=proj.id,
        department_id=dept_id,
        assigned_agent_id=agent_id,
        created_by_actor_type=ActorTypeEnum.CEO,
        created_by_actor_id=uuid.UUID(user_id),
        title="Deploy Gatekeeper",
        description="Deploy edge traffic filter gatekeeper.",
        status=TaskStatusEnum.PENDING_DEPENDENCIES,
        priority=TaskPriorityEnum.HIGH,
    )
    db_session.add_all([proj, t1, t2, t3])
    await db_session.commit()

    # Query Executive Overview
    resp = await client.get(f"/api/v1/enterprises/{biz['id']}/command-center/overview", headers=headers)
    assert resp.status_code == status.HTTP_200_OK
    data = resp.json()

    # Verify Business Health
    health = data["business_health"]
    assert health["tasks_total"] == 3
    assert health["tasks_completed"] == 1
    assert health["tasks_in_progress"] == 1
    assert health["tasks_blocked"] == 1
    assert round(health["task_completion_rate"], 1) == 33.3
    assert health["budget_allocated"] == 100000.0
    assert health["budget_spent"] == 25000.0
    assert health["system_operational_state"] == "ACTIVE"
    assert health["overall_score"] > 0

    # Verify Workforce Statistics
    wf = data["workforce_statistics"]
    assert wf["total_agents"] == len(agents)
    assert wf["active_agents"] > 0
    assert len(wf["by_department"]) > 0

    # Verify Project Progress
    projects_metric = data["project_progress"]
    assert len(projects_metric) >= 1
    p_engine = next((p for p in projects_metric if p["name"] == "NextGen Core Engine"), None)
    assert p_engine is not None
    assert p_engine["tasks_total"] == 3
    assert p_engine["tasks_completed"] == 1
    assert p_engine["completion_percentage"] == 33.3

    # Verify Department Performance
    dept_perf = data["department_performance"]
    assert len(dept_perf) > 0

    # Verify Activity Feed
    assert "recent_activity" in data


@pytest.mark.asyncio
async def test_company_wide_pause_and_resume_controls(client: AsyncClient, db_session: AsyncSession):
    """Test company-wide executive pause and resume controls affecting all active agents and operational state."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_for_command_center(
        client, "pause_resume@example.com"
    )
    biz_id = biz["id"]

    # 1. Trigger Company-Wide Pause
    pause_resp = await client.post(
        f"/api/v1/enterprises/{biz_id}/command-center/pause",
        headers=headers,
        json={"pause": True, "reason": "Founder emergency security review."},
    )
    assert pause_resp.status_code == status.HTTP_200_OK
    pause_data = pause_resp.json()
    assert pause_data["is_paused"] is True
    assert pause_data["operational_state"] == "PAUSED_BY_FOUNDER"
    assert pause_data["agents_affected"] > 0

    # Verify in Executive Overview
    overview = (await client.get(f"/api/v1/enterprises/{biz_id}/command-center/overview", headers=headers)).json()
    assert overview["business_health"]["system_operational_state"] == "PAUSED_BY_FOUNDER"
    assert overview["workforce_statistics"]["active_agents"] == 0
    assert overview["workforce_statistics"]["paused_agents"] == len(agents)

    # 2. Trigger Company-Wide Resume
    resume_resp = await client.post(
        f"/api/v1/enterprises/{biz_id}/command-center/pause",
        headers=headers,
        json={"pause": False, "reason": "Founder resumed operations."},
    )
    assert resume_resp.status_code == status.HTTP_200_OK
    resume_data = resume_resp.json()
    assert resume_data["is_paused"] is False
    assert resume_data["operational_state"] == "ACTIVE"
    assert resume_data["agents_affected"] > 0

    # Verify in Executive Overview
    overview_resumed = (await client.get(f"/api/v1/enterprises/{biz_id}/command-center/overview", headers=headers)).json()
    assert overview_resumed["business_health"]["system_operational_state"] == "ACTIVE"
    assert overview_resumed["workforce_statistics"]["paused_agents"] == 0
    assert overview_resumed["workforce_statistics"]["active_agents"] == len(agents)


@pytest.mark.asyncio
async def test_pending_approvals_workflow(client: AsyncClient, db_session: AsyncSession):
    """Test fetching and deciding pending executive approvals (APPROVE, REJECT, MODIFY)."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_for_command_center(
        client, "approvals@example.com"
    )
    biz_id = uuid.UUID(biz["id"])
    agent_id = uuid.UUID(agents[0]["id"])
    dept_id = uuid.UUID(agents[0]["department_id"])

    # Create task awaiting review
    task = Task(
        id=uuid.uuid4(),
        enterprise_id=biz_id,
        department_id=dept_id,
        assigned_agent_id=agent_id,
        created_by_actor_type=ActorTypeEnum.CEO,
        created_by_actor_id=uuid.UUID(user_id),
        title="Q3 Security Audit Deliverables",
        description="Comprehensive pentest analysis report.",
        status=TaskStatusEnum.UNDER_REVIEW,
        priority=TaskPriorityEnum.HIGH,
        requires_approval=True,
        review_notes="Pentest complete; CEO approval required to publish findings.",
        output_artifacts={"vulnerabilities_found": 0, "status": "CLEAN"},
    )
    db_session.add(task)
    await db_session.commit()

    # 1. List pending approvals
    list_resp = await client.get(f"/api/v1/enterprises/{biz['id']}/command-center/approvals", headers=headers)
    assert list_resp.status_code == status.HTTP_200_OK
    approvals = list_resp.json()
    assert len(approvals) == 1
    assert approvals[0]["id"] == str(task.id)
    assert approvals[0]["title"] == "Review Deliverable: Q3 Security Audit Deliverables"

    # 2. Reject with comments
    reject_resp = await client.post(
        f"/api/v1/enterprises/{biz['id']}/command-center/approvals/{task.id}/decide",
        headers=headers,
        json={"decision": "REJECT", "comment": "Need additional analysis on external API gateway."},
    )
    assert reject_resp.status_code == status.HTTP_200_OK
    assert reject_resp.json()["decision"] == "REJECT"
    assert reject_resp.json()["status"] == "IN_PROGRESS"

    # Put back in UNDER_REVIEW
    task_db = (await db_session.execute(select(Task).where(Task.id == task.id))).scalar_one()
    task_db.status = TaskStatusEnum.UNDER_REVIEW
    await db_session.commit()

    # 3. Approve
    approve_resp = await client.post(
        f"/api/v1/enterprises/{biz['id']}/command-center/approvals/{task.id}/decide",
        headers=headers,
        json={"decision": "APPROVE", "comment": "Excellent work. Approved."},
    )
    assert approve_resp.status_code == status.HTTP_200_OK
    assert approve_resp.json()["decision"] == "APPROVE"
    assert approve_resp.json()["status"] == "COMPLETED"

    # Verify list is now empty
    empty_list = (await client.get(f"/api/v1/enterprises/{biz['id']}/command-center/approvals", headers=headers)).json()
    assert len(empty_list) == 0


@pytest.mark.asyncio
async def test_natural_language_command_bar_parsing_and_execution(client: AsyncClient, db_session: AsyncSession):
    """Test natural language instruction translation into structured actions and confirmation validation."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_for_command_center(
        client, "cmd_bar@example.com"
    )
    biz_id = biz["id"]

    # 1. Deterministic Command: "pause all operations" -> requires confirmation
    parse_pause = await client.post(
        f"/api/v1/enterprises/{biz_id}/command-center/command/parse",
        headers=headers,
        json={"instruction": "Pause all operations immediately", "execute_immediately": False},
    )
    assert parse_pause.status_code == status.HTTP_200_OK
    action_pause = parse_pause.json()
    assert action_pause["action_type"] == "PAUSE_ENTERPRISE"
    assert action_pause["requires_confirmation"] is True
    assert action_pause["executed"] is False

    # Execute confirmed pause
    exec_pause = await client.post(
        f"/api/v1/enterprises/{biz_id}/command-center/command/execute",
        headers=headers,
        json={"action": action_pause},
    )
    assert exec_pause.status_code == status.HTTP_200_OK
    assert exec_pause.json()["executed"] is True
    assert exec_pause.json()["execution_result"]["is_paused"] is True

    # 2. Deterministic Command: "resume operations" -> executes immediately if requested
    parse_resume = await client.post(
        f"/api/v1/enterprises/{biz_id}/command-center/command/parse",
        headers=headers,
        json={"instruction": "Resume operations", "execute_immediately": True},
    )
    assert parse_resume.status_code == status.HTTP_200_OK
    action_resume = parse_resume.json()
    assert action_resume["action_type"] == "RESUME_ENTERPRISE"
    assert action_resume["executed"] is True
    assert action_resume["execution_result"]["is_paused"] is False

    # 3. LLM Parsed Command: "Create project Hyperdrive"
    parse_proj = await client.post(
        f"/api/v1/enterprises/{biz_id}/command-center/command/parse",
        headers=headers,
        json={"instruction": "Create project Hyperdrive with high budget", "execute_immediately": True},
    )
    assert parse_proj.status_code == status.HTTP_200_OK
    action_proj = parse_proj.json()
    assert action_proj["action_type"] == "CREATE_PROJECT"
    assert action_proj["executed"] is True
    assert action_proj["execution_result"]["name"] == "Project Hyperdrive"


@pytest.mark.asyncio
async def test_command_center_ownership_isolation(client: AsyncClient, db_session: AsyncSession):
    """Test strict multi-tenant ownership boundaries across command center endpoints."""
    biz1, token1, headers1, agents1, user1 = await _bootstrap_enterprise_for_command_center(
        client, "owner1_cc@example.com"
    )
    biz2, token2, headers2, agents2, user2 = await _bootstrap_enterprise_for_command_center(
        client, "owner2_cc@example.com"
    )

    # User 2 tries to access User 1's overview -> 403 Forbidden
    res1 = await client.get(f"/api/v1/enterprises/{biz1['id']}/command-center/overview", headers=headers2)
    assert res1.status_code == status.HTTP_403_FORBIDDEN

    # User 2 tries to pause User 1's company -> 403 Forbidden
    res2 = await client.post(
        f"/api/v1/enterprises/{biz1['id']}/command-center/pause",
        headers=headers2,
        json={"pause": True},
    )
    assert res2.status_code == status.HTTP_403_FORBIDDEN

    # User 2 tries to issue command bar instruction on User 1's company -> 403 Forbidden
    res3 = await client.post(
        f"/api/v1/enterprises/{biz1['id']}/command-center/command/parse",
        headers=headers2,
        json={"instruction": "Pause all operations"},
    )
    assert res3.status_code == status.HTTP_403_FORBIDDEN
