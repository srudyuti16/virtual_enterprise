import uuid
import pytest
from httpx import AsyncClient
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.infrastructure.llm.factory import set_llm_provider
from app.infrastructure.llm.mock import MockLLMProvider
from app.models import (
    ActorTypeEnum,
    Agent,
    AgentMemory,
    AgentMessage,
    MemoryAccessLevelEnum,
    MemoryTypeEnum,
    MessageScopeEnum,
    Project,
    Task,
    TaskPriorityEnum,
    TaskStatusEnum,
)
from app.memory.schemas import MemoryCreateRequest, MemoryUpdateRequest
from app.memory.service import MemoryService
from app.communication.schemas import MessageCreateRequest
from app.communication.service import CommunicationService
from tests.test_agent_management_system import SmartAgentTestLLMProvider


@pytest.fixture(autouse=True)
def setup_test_mock_llm():
    mock = SmartAgentTestLLMProvider()
    set_llm_provider(mock)
    yield mock


async def _bootstrap_enterprise_with_agent(client: AsyncClient, email: str):
    """Helper to register user, create enterprise, and provision agents."""
    reg = (await client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "Password123!Secure",
        "full_name": "Founder Dr. Taylor",
    })).json()
    token = reg["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    biz = (await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Cognitive Nexus Labs",
        "description": "Multi-agent decentralized enterprise systems.",
        "stage": "GROWTH",
        "industry": "Enterprise AI",
        "mission_statement": "Automate company operations securely.",
    })).json()
    biz_id = biz["id"]

    # Generate blueprint & org
    bp = (await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/analyses/{bp['id']}/approve", headers=headers, json={})

    org = (await client.post(f"/api/v1/enterprises/{biz_id}/organizations/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/organizations/{org['id']}/approve", headers=headers, json={"sync_to_departments": True})

    prov = (await client.post(f"/api/v1/enterprises/{biz_id}/agents/provision", headers=headers, json={})).json()
    agents = prov if isinstance(prov, list) else prov.get("created_agents", [])

    return biz, token, headers, agents, reg["user"]["id"]


@pytest.mark.asyncio
async def test_memory_crud_and_working_memory(client: AsyncClient, db_session: AsyncSession):
    """Test memory creation, retrieval, updates, deletion, and working memory scratchpad."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_with_agent(client, "mem_crud@example.com")
    biz_id = biz["id"]
    agent_id = agents[0]["id"]

    # 1. Create Semantic Memory
    create_payload = {
        "memory_type": "SEMANTIC",
        "title": "Corporate Brand Guidelines 2026",
        "content": "All official communications must use the tone of authoritative professionalism.",
        "context_tags": ["branding", "style_guide", "policy"],
        "importance_score": 4.5,
        "access_level": "OPERATIONAL",
        "metadata_payload": {"version": "2.1"},
    }
    resp = await client.post(f"/api/v1/enterprises/{biz_id}/memories", headers=headers, json=create_payload)
    assert resp.status_code == status.HTTP_201_CREATED
    mem_data = resp.json()
    mem_id = mem_data["id"]
    assert mem_data["title"] == "Corporate Brand Guidelines 2026"
    assert mem_data["importance_score"] == 4.5
    assert mem_data["access_level"] == "OPERATIONAL"

    # 2. Get Memory
    get_resp = await client.get(f"/api/v1/enterprises/{biz_id}/memories/{mem_id}", headers=headers)
    assert get_resp.status_code == status.HTTP_200_OK
    assert get_resp.json()["id"] == mem_id

    # 3. Update Memory
    update_payload = {
        "title": "Corporate Brand Guidelines 2026 Updated",
        "importance_score": 5.0,
    }
    put_resp = await client.put(f"/api/v1/enterprises/{biz_id}/memories/{mem_id}", headers=headers, json=update_payload)
    assert put_resp.status_code == status.HTTP_200_OK
    assert put_resp.json()["title"] == "Corporate Brand Guidelines 2026 Updated"
    assert put_resp.json()["importance_score"] == 5.0

    # 4. Working Memory Lifecycle
    fake_task_id = str(uuid.uuid4())
    save_wm = await client.post(
        f"/api/v1/enterprises/{biz_id}/memories/working/{fake_task_id}/{agent_id}",
        headers=headers,
        json={"scratchpad": {"active_step": 3, "hypothesis": "Market size is $4B"}, "notes": ["Checked 2 sources"]},
    )
    assert save_wm.status_code == status.HTTP_200_OK
    assert save_wm.json()["scratchpad"]["active_step"] == 3

    get_wm = await client.get(
        f"/api/v1/enterprises/{biz_id}/memories/working/{fake_task_id}/{agent_id}",
        headers=headers,
    )
    assert get_wm.status_code == status.HTTP_200_OK
    assert get_wm.json()["scratchpad"]["hypothesis"] == "Market size is $4B"

    del_wm = await client.delete(
        f"/api/v1/enterprises/{biz_id}/memories/working/{fake_task_id}",
        headers=headers,
    )
    assert del_wm.status_code == status.HTTP_204_NO_CONTENT

    # 5. Delete Memory
    del_resp = await client.delete(f"/api/v1/enterprises/{biz_id}/memories/{mem_id}", headers=headers)
    assert del_resp.status_code == status.HTTP_204_NO_CONTENT

    get_after_del = await client.get(f"/api/v1/enterprises/{biz_id}/memories/{mem_id}", headers=headers)
    assert get_after_del.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_contextual_retrieval_and_ranking(client: AsyncClient, db_session: AsyncSession):
    """Test contextual retrieval scoring based on query terms, tag overlap, and importance weighting."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_with_agent(client, "retrieval@example.com")
    biz_id = biz["id"]

    # Insert diverse memories
    mem1 = await client.post(f"/api/v1/enterprises/{biz_id}/memories", headers=headers, json={
        "memory_type": "SEMANTIC",
        "title": "Quantum Encryption Protocols",
        "content": "Use post-quantum lattice cryptography for all data at rest and in transit.",
        "context_tags": ["cryptography", "security", "encryption"],
        "importance_score": 4.8,
        "access_level": "OPERATIONAL",
    })
    assert mem1.status_code == status.HTTP_201_CREATED

    mem2 = await client.post(f"/api/v1/enterprises/{biz_id}/memories", headers=headers, json={
        "memory_type": "EPISODIC",
        "title": "Database Migration Outage Lessons",
        "content": "Alembic batch alter table is mandatory on SQLite during schema alterations.",
        "context_tags": ["database", "sqlite", "migration"],
        "importance_score": 3.0,
        "access_level": "OPERATIONAL",
    })
    assert mem2.status_code == status.HTTP_201_CREATED

    # Query matching cryptography
    search_resp = await client.post(f"/api/v1/enterprises/{biz_id}/memories/retrieve", headers=headers, json={
        "query": "lattice cryptography and encryption protocols",
        "tags": ["security"],
        "limit": 5,
    })
    assert search_resp.status_code == status.HTTP_200_OK
    results = search_resp.json()
    assert len(results) >= 1
    assert results[0]["title"] == "Quantum Encryption Protocols"
    assert results[0]["relevance_score"] > 0


@pytest.mark.asyncio
async def test_memory_access_level_hierarchy(client: AsyncClient, db_session: AsyncSession):
    """Test that operational roles cannot retrieve executive or managerial restricted memories."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_with_agent(client, "access_hierarchy@example.com")
    biz_id = biz["id"]

    # 1. Operational Memory
    await client.post(f"/api/v1/enterprises/{biz_id}/memories", headers=headers, json={
        "memory_type": "SEMANTIC",
        "title": "Standard Operating Procedure: Code Formatting",
        "content": "Run black and ruff before pull requests.",
        "context_tags": ["sop", "code"],
        "importance_score": 2.0,
        "access_level": "OPERATIONAL",
    })

    # 2. Managerial Memory
    await client.post(f"/api/v1/enterprises/{biz_id}/memories", headers=headers, json={
        "memory_type": "SEMANTIC",
        "title": "Department Performance Benchmarks",
        "content": "Quarterly KPI targets for middle management review.",
        "context_tags": ["management", "kpi"],
        "importance_score": 3.5,
        "access_level": "MANAGERIAL",
    })

    # 3. Executive Memory
    await client.post(f"/api/v1/enterprises/{biz_id}/memories", headers=headers, json={
        "memory_type": "SEMANTIC",
        "title": "Series A Term Sheet Negotiation Strategy",
        "content": "Strictly confidential founder and board valuation terms.",
        "context_tags": ["executive", "fundraising", "board"],
        "importance_score": 5.0,
        "access_level": "EXECUTIVE",
    })

    # Operational query: should only see OPERATIONAL
    op_results = (await client.post(f"/api/v1/enterprises/{biz_id}/memories/retrieve", headers=headers, json={
        "max_access_level": "OPERATIONAL",
        "limit": 10,
    })).json()
    assert len(op_results) == 1
    assert op_results[0]["access_level"] == "OPERATIONAL"

    # Managerial query: should see OPERATIONAL and MANAGERIAL
    mgr_results = (await client.post(f"/api/v1/enterprises/{biz_id}/memories/retrieve", headers=headers, json={
        "max_access_level": "MANAGERIAL",
        "limit": 10,
    })).json()
    assert len(mgr_results) == 2
    levels = {r["access_level"] for r in mgr_results}
    assert levels == {"OPERATIONAL", "MANAGERIAL"}

    # Executive query: should see all three
    exec_results = (await client.post(f"/api/v1/enterprises/{biz_id}/memories/retrieve", headers=headers, json={
        "max_access_level": "EXECUTIVE",
        "limit": 10,
    })).json()
    assert len(exec_results) == 3


@pytest.mark.asyncio
async def test_cross_enterprise_isolation(client: AsyncClient, db_session: AsyncSession):
    """Test strict isolation preventing cross-enterprise memory and message leakage."""
    biz1, token1, headers1, agents1, user1 = await _bootstrap_enterprise_with_agent(client, "ent1_owner@example.com")
    biz2, token2, headers2, agents2, user2 = await _bootstrap_enterprise_with_agent(client, "ent2_owner@example.com")

    # Enterprise 1 creates a memory
    mem1_resp = await client.post(f"/api/v1/enterprises/{biz1['id']}/memories", headers=headers1, json={
        "memory_type": "SEMANTIC",
        "title": "Ent1 Proprietary Algorithm",
        "content": "Secret sauce formula.",
        "context_tags": ["secret"],
        "importance_score": 5.0,
        "access_level": "EXECUTIVE",
    })
    mem1_id = mem1_resp.json()["id"]

    # User 2 attempts to access Ent1 memory -> 403 Forbidden
    forbidden_get = await client.get(f"/api/v1/enterprises/{biz1['id']}/memories/{mem1_id}", headers=headers2)
    assert forbidden_get.status_code == status.HTTP_403_FORBIDDEN

    # User 2 attempts to send message to Ent1 -> 403 Forbidden
    forbidden_msg = await client.post(f"/api/v1/enterprises/{biz1['id']}/messages", headers=headers2, json={
        "content": "Hello unauthorized enterprise",
        "scope": "DIRECT",
        "recipient_type": "AGENT",
        "recipient_id": agents1[0]["id"],
    })
    assert forbidden_msg.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.asyncio
async def test_automated_episodic_memory_recorders(client: AsyncClient, db_session: AsyncSession):
    """Test automated recording of task completion and review feedback into episodic memory."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_with_agent(client, "auto_records@example.com")
    biz_id = uuid.UUID(biz["id"])
    agent_id = uuid.UUID(agents[0]["id"])

    # Create dummy project and task
    project = Project(
        id=uuid.uuid4(),
        enterprise_id=biz_id,
        name="Platform Hardening",
        description="Core infrastructure resilience",
    )
    task = Task(
        id=uuid.uuid4(),
        enterprise_id=biz_id,
        project_id=project.id,
        department_id=uuid.UUID(agents[0]["department_id"]),
        assigned_agent_id=agent_id,
        created_by_actor_type=ActorTypeEnum.CEO,
        created_by_actor_id=uuid.UUID(user_id),
        title="Deploy Distributed Cache Cluster",
        description="Set up Redis replication with sentinels.",
        priority=TaskPriorityEnum.HIGH,
        status=TaskStatusEnum.IN_PROGRESS,
    )
    db_session.add_all([project, task])
    await db_session.commit()

    # 1. Record Review Feedback Episode
    feedback_mem = await MemoryService.record_review_feedback_episode(
        db=db_session,
        enterprise_id=biz_id,
        task_id=task.id,
        feedback_text="Configuration lacked TLS certificate termination on node 2.",
        approved=False,
    )
    assert feedback_mem is not None
    assert "review_rejected" in feedback_mem.context_tags
    assert feedback_mem.importance_score == 4.0
    assert "TLS certificate termination" in feedback_mem.content

    # 2. Record Task Completion Episode
    completion_mem = await MemoryService.record_task_completion_episode(
        db=db_session,
        enterprise_id=biz_id,
        task_id=task.id,
        deliverables={"redis_cluster_nodes": 3, "endpoint": "cache.internal:6379"},
        notes="High availability cache deployed and verified.",
    )
    assert completion_mem is not None
    assert "completed_task" in completion_mem.context_tags
    assert "redis_cluster_nodes" in completion_mem.content


@pytest.mark.asyncio
async def test_enterprise_communication_system(client: AsyncClient, db_session: AsyncSession):
    """Test founder-to-agent messaging, department channels, threads, and read states."""
    biz, token, headers, agents, user_id = await _bootstrap_enterprise_with_agent(client, "comm_test@example.com")
    biz_id = biz["id"]
    agent_id = agents[0]["id"]
    dept_id = agents[0]["department_id"]

    # 1. Founder Direct Message to Agent
    dm_resp = await client.post(f"/api/v1/enterprises/{biz_id}/messages", headers=headers, json={
        "content": "Please prioritize the Q3 security audit report.",
        "scope": "DIRECT",
        "recipient_type": "AGENT",
        "recipient_id": agent_id,
    })
    assert dm_resp.status_code == status.HTTP_201_CREATED
    dm_data = dm_resp.json()
    assert dm_data["is_read"] is False
    assert dm_data["sender_type"] == "CEO"
    assert dm_data["recipient_id"] == agent_id
    msg_id = dm_data["id"]

    # 2. Fetch Direct Message History
    history_resp = await client.get(
        f"/api/v1/enterprises/{biz_id}/messages/direct/{agent_id}",
        headers=headers,
    )
    assert history_resp.status_code == status.HTTP_200_OK
    assert len(history_resp.json()) == 1
    assert history_resp.json()[0]["id"] == msg_id

    # 3. Department Channel Message
    dept_resp = await client.post(f"/api/v1/enterprises/{biz_id}/messages", headers=headers, json={
        "content": "All engineering agents: standby for scheduled maintenance window.",
        "scope": "DEPARTMENT",
        "department_id": dept_id,
    })
    assert dept_resp.status_code == status.HTTP_201_CREATED
    dept_msg = dept_resp.json()

    # Query Department Channel Messages
    channel_list = await client.get(
        f"/api/v1/enterprises/{biz_id}/messages/channel?department_id={dept_id}",
        headers=headers,
    )
    assert channel_list.status_code == status.HTTP_200_OK
    assert len(channel_list.json()) >= 1
    assert any(m["id"] == dept_msg["id"] for m in channel_list.json())

    # 4. Message Threading / Nested Reply
    reply_resp = await client.post(f"/api/v1/enterprises/{biz_id}/messages", headers=headers, json={
        "content": "Acknowledged. Maintenance scripts prepped.",
        "scope": "DEPARTMENT",
        "department_id": dept_id,
        "parent_message_id": dept_msg["id"],
    })
    assert reply_resp.status_code == status.HTTP_201_CREATED
    reply_data = reply_resp.json()
    assert reply_data["parent_message_id"] == dept_msg["id"]

    # Get Thread
    thread_resp = await client.get(
        f"/api/v1/enterprises/{biz_id}/messages/thread/{dept_msg['id']}",
        headers=headers,
    )
    assert thread_resp.status_code == status.HTTP_200_OK
    thread_json = thread_resp.json()
    assert thread_json["parent"]["id"] == dept_msg["id"]
    assert len(thread_json["replies"]) == 1
    assert thread_json["replies"][0]["id"] == reply_data["id"]

    # 5. Mark Messages Read
    mark_read_resp = await client.post(f"/api/v1/enterprises/{biz_id}/messages/read", headers=headers, json={
        "message_ids": [msg_id, dept_msg["id"]],
    })
    assert mark_read_resp.status_code == status.HTTP_200_OK
    assert mark_read_resp.json()["marked_count"] >= 1
