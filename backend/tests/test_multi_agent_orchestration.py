import uuid
import pytest
from httpx import AsyncClient
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.infrastructure.llm.factory import set_llm_provider
from app.infrastructure.llm.mock import MockLLMProvider
from app.models import AgentCheckpoint, Task, TaskExecution, TaskStatusEnum
from app.orchestration.tools import ToolExecutor, ENTERPRISE_TOOLS
from tests.test_business_intelligence import SAMPLE_VALID_BLUEPRINT
from tests.test_organization_generator import VALID_ORG_PAYLOAD


class SmartOrchestrationLLMProvider(MockLLMProvider):
    """Smart mock provider returning valid structured JSON payloads for Manager, Researcher, and Reviewer."""

    def __init__(self, reviewer_verdict="APPROVED", reviewer_score=90):
        super().__init__()
        self.reviewer_verdict = reviewer_verdict
        self.reviewer_score = reviewer_score

    async def generate_json(self, prompt: str, system_prompt=None, model=None, temperature=0.2):
        if system_prompt and "Organizational Architect" in system_prompt:
            return VALID_ORG_PAYLOAD

        if "supervise, scope, and decompose" in prompt or "execution plan" in prompt:
            return {
                "problem_summary": "Design and validate autonomous telemetry ingest pipeline.",
                "operational_subtasks": [
                    "Query telemetry specifications via file_reader",
                    "Conduct industry benchmark analysis using web_search",
                    "Calculate bandwidth throughput with metric_calculator",
                ],
                "acceptance_criteria": [
                    "Must specify ingestion throughput > 10,000 events/sec",
                    "Must include fault tolerance architecture",
                    "Must provide concrete data schema",
                ],
                "recommended_tools": ["file_reader", "web_search", "metric_calculator"],
                "quality_threshold": 75,
            }

        if "research deliverable" in prompt or "Specialist Worker" in prompt:
            return {
                "executive_summary": "Autonomous telemetry pipeline engineered with sub-millisecond p99 latency.",
                "key_findings": [
                    "Achieved 15,200 events/sec ingestion rate.",
                    "Dual-channel cold gas thruster telemetry validated.",
                    "Zero packet loss during simulation stress tests.",
                ],
                "deliverable_artifacts": {
                    "architecture": "EventDriven-Streaming",
                    "throughput_eps": 15200,
                    "telemetry_format": "Protobuf-v3",
                },
                "self_assessment": "All acceptance criteria verified against specifications.",
            }

        if "quality assurance" in prompt or "Reviewer" in prompt:
            return {
                "score": self.reviewer_score,
                "criteria_evaluations": [
                    {"criterion": "Throughput > 10,000 events/sec", "status": "PASSED", "notes": "Achieved 15,200."},
                    {"criterion": "Fault tolerance architecture", "status": "PASSED", "notes": "Dual-channel failover."},
                    {"criterion": "Concrete data schema", "status": "PASSED", "notes": "Protobuf-v3 documented."},
                ],
                "strengths": ["Clear quantitative throughput", "Production-ready schema"],
                "deficiencies": [] if self.reviewer_verdict == "APPROVED" else ["Telemetry validation lacks edge cases."],
                "verdict": self.reviewer_verdict,
                "notes": "Excellent engineering work. Verified and approved.",
            }

        return SAMPLE_VALID_BLUEPRINT


@pytest.fixture
def mock_orchestration_llm():
    mock = SmartOrchestrationLLMProvider()
    set_llm_provider(mock)
    yield mock


async def _bootstrap_enterprise_for_orchestration(client: AsyncClient, email: str) -> tuple[dict, str, dict, list]:
    """Helper to bootstrap enterprise with approved blueprint, org, and provisioned persistent agents."""
    reg = (await client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "Password123!Secure",
        "full_name": "Commander Shepard",
    })).json()
    token = reg["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    biz = (await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Normandy Aerospace",
        "description": "Deep space propulsion and reconnaissance multi-agent operations.",
        "stage": "Growth",
        "industry": "Aerospace",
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
async def test_genuine_three_agent_workflow_execution(client: AsyncClient, mock_orchestration_llm: SmartOrchestrationLLMProvider):
    """Test full execution of genuine Manager, Researcher, and Reviewer LangGraph workflow."""
    biz, token, headers, agents = await _bootstrap_enterprise_for_orchestration(client, "triad_founder@veos.dev")
    biz_id = biz["id"]

    # Create task with requires_approval=False
    task = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Ingestion Pipeline Engineering",
        "description": "Engineer high-throughput real-time telemetry ingestion system.",
        "requires_approval": False,
    })).json()
    task_id = task["id"]

    # Trigger Multi-Agent Orchestration Workflow
    res = await client.post(
        f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/orchestrate",
        headers=headers,
        json={"max_iterations": 3, "timeout_seconds": 60},
    )
    assert res.status_code == status.HTTP_200_OK
    result = res.json()

    assert result["status"] == "COMPLETED"
    assert result["task_id"] == task_id
    assert "manager_plan" in result
    assert "problem_summary" in result["manager_plan"]
    assert "research_findings" in result
    assert result["research_findings"]["deliverable_artifacts"]["throughput_eps"] == 15200

    # Verify tool calls were executed and recorded
    assert len(result["tool_calls"]) >= 2
    tool_names = [tc["tool"] for tc in result["tool_calls"]]
    assert "web_search" in tool_names
    assert "file_reader" in tool_names

    # Verify Reviewer Approved
    assert result["review_verdict"] == "APPROVED"
    assert result["review_feedback"]["score"] >= 75

    # Verify Audit Trail
    audit_nodes = [entry["node"] for entry in result["audit_trail"]]
    assert "manager_supervise" in audit_nodes
    assert "researcher_execute" in audit_nodes
    assert "reviewer_evaluate" in audit_nodes
    assert "complete_task" in audit_nodes

    # Verify task in DB updated to COMPLETED
    t_fresh = (await client.get(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}", headers=headers)).json()
    assert t_fresh["status"] == "COMPLETED"
    assert t_fresh["output_artifacts"]["artifacts"]["throughput_eps"] == 15200


@pytest.mark.asyncio
async def test_tool_permission_enforcement(client: AsyncClient, mock_orchestration_llm: SmartOrchestrationLLMProvider):
    """Verify tool execution enforcement: allowed tools execute while denied or unlisted tools are blocked."""
    biz, token, headers, agents = await _bootstrap_enterprise_for_orchestration(client, "tools_founder@veos.dev")
    agent_id = agents[0]["id"]

    # Configure agent with specific tool whitelist and denylist
    update_res = await client.patch(
        f"/api/v1/enterprises/{biz['id']}/agents/{agent_id}",
        headers=headers,
        json={
            "tool_access": {
                "allowed_tools": ["file_reader"],
                "denied_tools": ["web_search", "dangerous_eval"],
            }
        },
    )
    assert update_res.status_code == status.HTTP_200_OK
    updated_agent = update_res.json()

    from app.agents.schemas import AgentRuntimeConfig

    agent_cfg = AgentRuntimeConfig(
        agent_id=uuid.UUID(agent_id),
        enterprise_id=uuid.UUID(biz["id"]),
        name=updated_agent["name"],
        callsign=updated_agent["callsign"],
        role_title=updated_agent["role_title"],
        department_code=updated_agent["department_code"],
        system_prompt="Execute carefully.",
        memory_reference="mem_123",
        llm_provider="ollama",
        model_name="llama3.1:latest",
        temperature=0.2,
        max_tokens=4096,
        allowed_tools=["file_reader"],
        denied_tools=["web_search", "dangerous_eval"],
        approval_threshold_usd=50.0,
        max_daily_budget_usd=100.0,
        can_delegate_tasks=True,
        requires_founder_approval=False,
    )

    # 1. Allowed tool succeeds
    allowed_res = await ToolExecutor.execute_tool("file_reader", {"file_path": "spec.md"}, agent_cfg)
    assert allowed_res.success is True
    assert allowed_res.output["status"] == "LOADED"

    # 2. Denied tool is blocked
    denied_res = await ToolExecutor.execute_tool("web_search", {"query": "test"}, agent_cfg)
    assert denied_res.success is False
    assert "explicitly DENIED" in denied_res.error

    # 3. Unlisted tool is blocked
    unlisted_res = await ToolExecutor.execute_tool("metric_calculator", {}, agent_cfg)
    assert unlisted_res.success is False
    assert "not in the allowed permissions whitelist" in unlisted_res.error


@pytest.mark.asyncio
async def test_dependency_guardrail_prevents_orchestration(client: AsyncClient, mock_orchestration_llm: SmartOrchestrationLLMProvider):
    """Verify orchestration refuses to run if prerequisite dependencies are unsatisfied."""
    biz, token, headers, agents = await _bootstrap_enterprise_for_orchestration(client, "dep_founder@veos.dev")
    biz_id = biz["id"]

    # Prerequisite task
    t1 = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Hardware Provisioning",
        "requires_approval": False,
    })).json()

    # Blocked task
    t2 = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Firmware Deployment",
        "dependency_ids": [t1["id"]],
        "requires_approval": False,
    })).json()

    # Attempting to orchestrate t2 must fail because t1 is incomplete
    res = await client.post(
        f"/api/v1/enterprises/{biz_id}/tasks/{t2['id']}/orchestrate",
        headers=headers,
        json={},
    )
    assert res.status_code == status.HTTP_400_BAD_REQUEST
    assert "unmet prerequisite blocking dependencies" in res.json()["detail"].lower()


@pytest.mark.asyncio
async def test_human_escalation_and_resumption_flow(client: AsyncClient, mock_orchestration_llm: SmartOrchestrationLLMProvider):
    """Verify workflow pauses for founder approval when requires_approval=True and successfully resumes."""
    biz, token, headers, agents = await _bootstrap_enterprise_for_orchestration(client, "human_founder@veos.dev")
    biz_id = biz["id"]

    # Task requiring CEO approval
    task = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Mission Trajectory Calculation",
        "requires_approval": True,
    })).json()
    task_id = task["id"]

    # Trigger orchestration
    run_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/orchestrate",
        headers=headers,
        json={},
    )
    assert run_res.status_code == status.HTTP_200_OK
    run_data = run_res.json()
    assert run_data["status"] == "AWAITING_HUMAN_APPROVAL"

    # Verify task in DB is in UNDER_REVIEW
    t_db = (await client.get(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}", headers=headers)).json()
    assert t_db["status"] == "UNDER_REVIEW"

    # Query orchestration status endpoint
    st_res = await client.get(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/orchestrate/status", headers=headers)
    assert st_res.status_code == status.HTTP_200_OK
    st_data = st_res.json()
    assert st_data["has_workflow"] is True
    assert st_data["status"] == "AWAITING_HUMAN_APPROVAL"
    assert st_data["checkpoint_id"] is not None

    # Founder approves deliverable via /resume
    resume_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/orchestrate/resume",
        headers=headers,
        json={"action": "approve", "feedback_notes": "Trajectory verified against orbital ephemeris."},
    )
    assert resume_res.status_code == status.HTTP_200_OK
    resumed = resume_res.json()
    assert resumed["status"] == "COMPLETED"
    assert resumed["human_decision"] == "APPROVED"

    # Verify final task state in DB
    final_task = (await client.get(f"/api/v1/enterprises/{biz_id}/tasks/{task_id}", headers=headers)).json()
    assert final_task["status"] == "COMPLETED"
    assert final_task["approved_by"] == "CEO"


@pytest.mark.asyncio
async def test_revision_cycle_and_infinite_delegation_guardrail(client: AsyncClient):
    """Verify revision loop and infinite delegation cutoff when reviewer repeatedly requests revisions."""
    # Set reviewer to request revisions
    strict_llm = SmartOrchestrationLLMProvider(reviewer_verdict="NEEDS_REVISION", reviewer_score=60)
    set_llm_provider(strict_llm)

    biz, token, headers, agents = await _bootstrap_enterprise_for_orchestration(client, "revision_founder@veos.dev")
    biz_id = biz["id"]

    task = (await client.post(f"/api/v1/enterprises/{biz_id}/tasks", headers=headers, json={
        "title": "Quantum Encryption Protocol",
        "requires_approval": False,
    })).json()
    task_id = task["id"]

    # Run with max_iterations=2 to trigger cutoff guardrail
    res = await client.post(
        f"/api/v1/enterprises/{biz_id}/tasks/{task_id}/orchestrate",
        headers=headers,
        json={"max_iterations": 2},
    )
    assert res.status_code == status.HTTP_200_OK
    result = res.json()

    # Because max_iterations was reached, reviewer escalated to human
    assert result["status"] == "AWAITING_HUMAN_APPROVAL"
    assert result["review_verdict"] == "ESCALATE"
    assert "exceeded" in result["review_feedback"]["notes"].lower()


@pytest.mark.asyncio
async def test_orchestration_ownership_isolation(client: AsyncClient, mock_orchestration_llm: SmartOrchestrationLLMProvider):
    """Ensure User B cannot orchestrate or inspect workflows belonging to User A."""
    biz_a, _, headers_a, _ = await _bootstrap_enterprise_for_orchestration(client, "user_a@veos.dev")
    biz_b, _, headers_b, _ = await _bootstrap_enterprise_for_orchestration(client, "user_b@veos.dev")

    # User A creates a task
    task_a = (await client.post(f"/api/v1/enterprises/{biz_a['id']}/tasks", headers=headers_a, json={
        "title": "Confidential AI Architecture"
    })).json()

    # User B attempts to orchestrate User A's task
    hack_res = await client.post(
        f"/api/v1/enterprises/{biz_a['id']}/tasks/{task_a['id']}/orchestrate",
        headers=headers_b,
        json={},
    )
    assert hack_res.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)
