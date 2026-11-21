import uuid
import pytest
from httpx import AsyncClient
from fastapi import status

from app.infrastructure.llm.factory import set_llm_provider
from app.infrastructure.llm.mock import MockLLMProvider
from tests.test_business_intelligence import SAMPLE_VALID_BLUEPRINT
from tests.test_organization_generator import VALID_ORG_PAYLOAD


class SmartTaskTestLLMProvider(MockLLMProvider):
    async def generate_json(self, prompt: str, system_prompt=None, model=None, temperature=0.2):
        if system_prompt and "Organizational Architect" in system_prompt:
            return VALID_ORG_PAYLOAD
        return SAMPLE_VALID_BLUEPRINT


@pytest.fixture(autouse=True)
def setup_task_test_mock_llm():
    mock = SmartTaskTestLLMProvider()
    set_llm_provider(mock)
    yield mock


async def _bootstrap_enterprise_with_agents(client: AsyncClient, email: str) -> tuple[dict, str, dict, list]:
    """Helper to bootstrap an enterprise with approved blueprint, org, and provisioned agents."""
    reg = (await client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "Password123!Secure",
        "full_name": "Marcus Aurelius",
    })).json()
    token = reg["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    biz = (await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Starlight Robotics Corp",
        "description": "Deep space autonomous mining robotics systems.",
        "stage": "Growth",
        "industry": "Aerospace & Robotics",
    })).json()
    biz_id = biz["id"]

    # 1. Blueprint & Org
    bp = (await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/analyses/{bp['id']}/approve", headers=headers, json={})

    org = (await client.post(f"/api/v1/enterprises/{biz_id}/organizations/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/organizations/{org['id']}/approve", headers=headers, json={"sync_to_departments": True})

    # 2. Provision Agents
    agents = (await client.post(
        f"/api/v1/enterprises/{biz_id}/agents/provision",
        headers=headers,
        json={"default_model": "llama3.1:latest", "default_provider": "ollama"},
    )).json()

    return biz, token, headers, agents


@pytest.mark.asyncio
async def test_project_crud_and_metrics(client: AsyncClient):
    """Test creating, reading, updating, and tracking project completion metrics."""
    biz, token, headers, agents = await _bootstrap_enterprise_with_agents(client, "project_founder@veos.dev")
    biz_id = biz["id"]

    # 1. Create Project
    proj_res = await client.post(f"/api/v1/enterprises/{biz_id}/projects", headers=headers, json={
        "name": "Orbital Drill Propulsion Upgrade",
        "description": "Upgrade guidance computer and cold gas thrusters.",
        "priority": "HIGH",
        "budget": 250000.0,
    })
    assert proj_res.status_code == status.HTTP_201_CREATED
    proj = proj_res.json()
    proj_id = proj["id"]
    assert proj["name"] == "Orbital Drill Propulsion Upgrade"
    assert proj["status"] == "PLANNING"
    assert proj["total_tasks"] == 0

    # 2. Update Project
    up_res = await client.put(f"/api/v1/enterprises/{biz_id}/projects/{proj_id}", headers=headers, json={
        "status": "ACTIVE",
        "description": "Updated propulsion specification documentation.",
    })
    assert up_res.status_code == status.HTTP_200_OK
    assert up_res.json()["status"] == "ACTIVE"

    # 3. List Projects
    list_res = await client.get(f"/api/v1/enterprises/{biz_id}/projects", headers=headers)
    assert list_res.status_code == status.HTTP_200_OK
    projects = list_res.json()
    assert len(projects) == 1
    assert projects[0]["id"] == proj_id


@pytest.mark.asyncio
async def test_task_creation_and_initial_status(client: AsyncClient):
    """Test task creation with automatic status determination based on dependencies."""
    biz, token, headers, agents = await _bootstrap_enterprise_with_agents(client, "task_founder@veos.dev")
    biz_id = biz["id"]
    agent_id = agents[0]["id"]

    # 1. Create a task with NO dependencies -> should be READY immediately
    t1_res = await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Thruster Telemetry Specification",
        "description": "Specify CAN bus protocol for telemetry sensors.",
        "assigned_agent_id": agent_id,
        "priority": "HIGH",
        "requires_approval": True,
    })
    assert t1_res.status_code == status.HTTP_201_CREATED
    t1 = t1_res.json()
    assert t1["status"] == "READY"
    assert t1["assigned_agent_id"] == agent_id
    t1_id = t1["id"]

    # 2. Create second task that depends on task 1 -> should start in PENDING_DEPENDENCIES
    t2_res = await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Thruster Firmware Implementation",
        "description": "Implement embedded C driver for the CAN telemetry.",
        "assigned_agent_id": agent_id,
        "priority": "HIGH",
        "dependency_ids": [t1_id],
    })
    assert t2_res.status_code == status.HTTP_201_CREATED
    t2 = t2_res.json()
    assert t2["status"] == "PENDING_DEPENDENCIES"
    assert len(t2["dependencies"]) == 1
    assert t2["dependencies"][0]["depends_on_task_id"] == t1_id


@pytest.mark.asyncio
async def test_circular_dependency_detection(client: AsyncClient):
    """Test rejection of circular dependencies across 1-hop, 2-hop, and 3-hop cycles."""
    biz, token, headers, agents = await _bootstrap_enterprise_with_agents(client, "cycle_founder@veos.dev")
    biz_id = biz["id"]

    # Create 3 tasks
    res_a = await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={"title": "Task A"})
    res_b = await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={"title": "Task B"})
    res_c = await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={"title": "Task C"})
    id_a = res_a.json()["id"]
    id_b = res_b.json()["id"]
    id_c = res_c.json()["id"]

    # 1. Self-dependency: Task A cannot depend on Task A
    self_res = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{id_a}/dependencies", headers=headers, json={
        "depends_on_task_id": id_a
    })
    assert self_res.status_code == status.HTTP_400_BAD_REQUEST
    assert "cannot depend on itself" in self_res.json()["detail"].lower()

    # 2. Direct cycle: B depends on A, then A tries to depend on B
    dep_ba = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{id_b}/dependencies", headers=headers, json={
        "depends_on_task_id": id_a
    })
    assert dep_ba.status_code == status.HTTP_201_CREATED

    cycle_ab = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{id_a}/dependencies", headers=headers, json={
        "depends_on_task_id": id_b
    })
    assert cycle_ab.status_code == status.HTTP_400_BAD_REQUEST
    assert "circular dependency" in cycle_ab.json()["detail"].lower()

    # 3. Multi-hop cycle: C depends on B (so C -> B -> A). Trying A -> C must fail.
    dep_cb = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{id_c}/dependencies", headers=headers, json={
        "depends_on_task_id": id_b
    })
    assert dep_cb.status_code == status.HTTP_201_CREATED

    cycle_ac = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{id_a}/dependencies", headers=headers, json={
        "depends_on_task_id": id_c
    })
    assert cycle_ac.status_code == status.HTTP_400_BAD_REQUEST
    assert "circular dependency" in cycle_ac.json()["detail"].lower()


@pytest.mark.asyncio
async def test_dependency_resolution_cascade_and_execution_guardrails(client: AsyncClient):
    """Verify that agents cannot execute blocked tasks, and completing prerequisites unblocks downstream tasks."""
    biz, token, headers, agents = await _bootstrap_enterprise_with_agents(client, "cascade_founder@veos.dev")
    biz_id = biz["id"]
    agent_id = agents[0]["id"]

    # Task 1 (Prerequisite)
    t1 = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Draft Sensor Spec",
        "assigned_agent_id": agent_id,
        "requires_approval": False,
    })).json()
    t1_id = t1["id"]

    # Task 2 (Blocked by Task 1)
    t2 = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Implement Sensor Driver",
        "assigned_agent_id": agent_id,
        "dependency_ids": [t1_id],
        "requires_approval": False,
    })).json()
    t2_id = t2["id"]
    assert t2["status"] == "PENDING_DEPENDENCIES"

    # Guardrail: Attempting to transition Task 2 to IN_PROGRESS must fail
    fail_res = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{t2_id}/status", headers=headers, json={
        "status": "IN_PROGRESS"
    })
    assert fail_res.status_code == status.HTTP_400_BAD_REQUEST
    assert "prerequisite" in fail_res.json()["detail"].lower() or "incomplete" in fail_res.json()["detail"].lower()

    # Advance Task 1 to IN_PROGRESS
    start_t1 = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{t1_id}/status", headers=headers, json={
        "status": "IN_PROGRESS"
    })
    assert start_t1.status_code == status.HTTP_200_OK

    # Complete Task 1
    complete_t1 = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{t1_id}/status", headers=headers, json={
        "status": "COMPLETED",
        "reason": "Specification completed and signed off.",
    })
    assert complete_t1.status_code == status.HTTP_200_OK

    # Cascade Check: Task 2 should now automatically be READY
    t2_fresh = (await client.get(f"/api/v1/enterprises/{biz_id}/tasks/{t2_id}", headers=headers)).json()
    assert t2_fresh["status"] == "READY"

    # Now Task 2 can legally transition to IN_PROGRESS
    start_t2 = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{t2_id}/status", headers=headers, json={
        "status": "IN_PROGRESS"
    })
    assert start_t2.status_code == status.HTTP_200_OK
    assert start_t2.json()["status"] == "IN_PROGRESS"


@pytest.mark.asyncio
async def test_review_and_approval_workflow(client: AsyncClient):
    """Test full review lifecycle: submit deliverables, request revisions, and founder approval."""
    biz, token, headers, agents = await _bootstrap_enterprise_with_agents(client, "review_founder@veos.dev")
    biz_id = biz["id"]
    agent_id = agents[0]["id"]

    # Create task with requires_approval=True
    task = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Cryogenic Valve Safety Audit",
        "assigned_agent_id": agent_id,
        "requires_approval": True,
    })).json()
    task_id = task["id"]

    # Start task
    await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/status", headers=headers, json={
        "status": "IN_PROGRESS"
    })

    # 1. Agent submits deliverable for review
    deliverables = {
        "report_url": "s3://reports/cryo_audit_v1.pdf",
        "pressure_limits_kpa": [1200, 1500, 1800],
        "passed": False,
    }
    sub_res = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/review", headers=headers, json={
        "action": "submit",
        "deliverables": deliverables,
        "review_notes": "First draft of audit complete. High pressure test pending verification.",
    })
    assert sub_res.status_code == status.HTTP_200_OK
    sub_data = sub_res.json()
    assert sub_data["status"] == "UNDER_REVIEW"
    assert sub_data["deliverables"] == deliverables

    # 2. Founder requests changes
    rev_res = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/review", headers=headers, json={
        "action": "request_changes",
        "review_notes": "Please rerun simulation with 2200 kPa pressure spike.",
    })
    assert rev_res.status_code == status.HTTP_200_OK
    rev_data = rev_res.json()
    assert rev_data["status"] == "IN_PROGRESS"
    assert rev_data["review_notes"] == "Please rerun simulation with 2200 kPa pressure spike."

    # 3. Agent resubmits improved deliverable
    deliverables_v2 = {
        "report_url": "s3://reports/cryo_audit_v2.pdf",
        "pressure_limits_kpa": [1200, 1500, 1800, 2200],
        "passed": True,
    }
    await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/review", headers=headers, json={
        "action": "submit",
        "deliverables": deliverables_v2,
        "review_notes": "2200 kPa spike test verified successfully.",
    })

    # 4. Founder approves
    appr_res = await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/review", headers=headers, json={
        "action": "approve",
        "review_notes": "Excellent job. Meets all space-grade certification standards.",
    })
    assert appr_res.status_code == status.HTTP_200_OK
    appr_data = appr_res.json()
    assert appr_data["status"] == "COMPLETED"
    assert appr_data["approved_by"] is not None
    assert appr_data["approved_at"] is not None
    assert len(appr_data["history"]) >= 4  # Tracked each transition


@pytest.mark.asyncio
async def test_kanban_board_aggregation(client: AsyncClient):
    """Test Kanban board endpoint correctly partitions tasks by lifecycle lane."""
    biz, token, headers, agents = await _bootstrap_enterprise_with_agents(client, "kanban_founder@veos.dev")
    biz_id = biz["id"]

    # Create tasks in different states
    # 1. Backlog (unassigned or ready)
    await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={"title": "Task 1"})
    # 2. In progress
    t2 = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={"title": "Task 2"})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/tasks/{t2['id']}/status", headers=headers, json={"status": "IN_PROGRESS"})

    # Fetch Kanban board
    kb_res = await client.get(f"/api/v1/enterprises/{biz_id}/tasks/kanban", headers=headers)
    assert kb_res.status_code == status.HTTP_200_OK
    kb = kb_res.json()
    assert kb["enterprise_id"] == biz_id
    assert kb["total_tasks"] == 2
    column_statuses = [col["status"] for col in kb["columns"]]
    assert "READY" in column_statuses
    assert "IN_PROGRESS" in column_statuses
    assert "COMPLETED" in column_statuses


@pytest.mark.asyncio
async def test_enterprise_ownership_isolation(client: AsyncClient):
    """Ensure User B cannot access or modify projects/tasks belonging to User A."""
    biz_a, _, headers_a, _ = await _bootstrap_enterprise_with_agents(client, "owner_a@veos.dev")
    biz_b, _, headers_b, _ = await _bootstrap_enterprise_with_agents(client, "owner_b@veos.dev")

    # User A creates a project and task
    proj_a = (await client.post(f"/api/v1/enterprises/{biz_a['id']}/projects", headers=headers_a, json={
        "name": "Secret Project Alpha"
    })).json()
    task_a = (await client.post(f"/api/v1/enterprises/{biz_a['id']}/tasks", headers=headers_a, json={
        "title": "Secret Task Alpha",
        "project_id": proj_a["id"]
    })).json()

    # User B attempts to access User A's project
    b_proj_get = await client.get(f"/api/v1/enterprises/{biz_a['id']}/projects/{proj_a['id']}", headers=headers_b)
    assert b_proj_get.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

    # User B attempts to access User A's task
    b_task_get = await client.get(f"/api/v1/enterprises/{biz_a['id']}/tasks/{task_a['id']}", headers=headers_b)
    assert b_task_get.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

    # User B attempts to update User A's task
    b_task_put = await client.put(f"/api/v1/enterprises/{biz_a['id']}/tasks/{task_a['id']}", headers=headers_b, json={
        "title": "Hacked Title"
    })
    assert b_task_put.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)
