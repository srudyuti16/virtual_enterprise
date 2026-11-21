import uuid
import pytest
from httpx import AsyncClient
from fastapi import status
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.infrastructure.llm.factory import set_llm_provider
from app.main import app
from app.models import ActorTypeEnum, EnterpriseEvent
from app.realtime.service import EventDispatcher
from tests.test_agent_management_system import SmartAgentTestLLMProvider


@pytest.fixture(autouse=True)
def setup_mock_llm():
    mock = SmartAgentTestLLMProvider()
    set_llm_provider(mock)
    yield mock


async def _bootstrap_enterprise_for_realtime(client: AsyncClient, email: str = "rt_founder@example.com"):
    # 1. Register & login founder
    reg = (await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!Secure", "full_name": "Realtime Founder"},
    )).json()
    token = reg["access_token"]
    user_id = reg["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create enterprise
    biz = (await client.post(
        "/api/v1/enterprises",
        headers=headers,
        json={
            "name": "Realtime Velocity Inc",
            "description": "High frequency autonomous enterprise.",
            "stage": "GROWTH",
            "industry": "Realtime Systems",
            "mission_statement": "Stream enterprise telemetry instantaneously.",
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

    return ent_id, token, headers, user_id, agents


@pytest.mark.asyncio
async def test_event_storage_and_monotonic_ordering(client: AsyncClient, db_session: AsyncSession):
    ent_id, token, headers, user_id, agents = await _bootstrap_enterprise_for_realtime(client, "seq_founder@example.com")
    ent_uuid = uuid.UUID(ent_id)

    # Publish 3 sequential events
    ev1 = await EventDispatcher.publish_event(
        db=db_session,
        enterprise_id=ent_uuid,
        event_type="TASK_CREATED",
        entity_type="TASK",
        entity_id=uuid.uuid4(),
        actor_type=ActorTypeEnum.CEO,
        actor_id=uuid.UUID(user_id),
        payload={"title": "First Task"},
    )
    ev2 = await EventDispatcher.publish_event(
        db=db_session,
        enterprise_id=ent_uuid,
        event_type="AGENT_STATUS_CHANGED",
        entity_type="AGENT",
        entity_id=uuid.uuid4(),
        actor_type=ActorTypeEnum.SYSTEM,
        actor_id=None,
        payload={"new_status": "REASONING"},
    )
    ev3 = await EventDispatcher.publish_event(
        db=db_session,
        enterprise_id=ent_uuid,
        event_type="APPROVAL_REQUESTED",
        entity_type="APPROVAL",
        entity_id=uuid.uuid4(),
        actor_type=ActorTypeEnum.AGENT,
        actor_id=uuid.uuid4(),
        payload={"action": "BUDGET_INCREASE"},
    )

    assert ev1.sequence_number == 1
    assert ev2.sequence_number == 2
    assert ev3.sequence_number == 3

    # Verify persistence in database
    stmt = select(EnterpriseEvent).where(EnterpriseEvent.enterprise_id == ent_uuid).order_by(EnterpriseEvent.sequence_number.asc())
    saved_events = (await db_session.execute(stmt)).scalars().all()
    assert len(saved_events) == 3
    assert [e.sequence_number for e in saved_events] == [1, 2, 3]
    assert saved_events[0].event_type == "TASK_CREATED"
    assert saved_events[1].event_type == "AGENT_STATUS_CHANGED"
    assert saved_events[2].event_type == "APPROVAL_REQUESTED"


@pytest.mark.asyncio
async def test_event_reconciliation_endpoint(client: AsyncClient, db_session: AsyncSession):
    ent_id, token, headers, user_id, _ = await _bootstrap_enterprise_for_realtime(client, "recon_founder@example.com")
    ent_uuid = uuid.UUID(ent_id)

    # Publish 5 events
    for i in range(1, 6):
        await EventDispatcher.publish_event(
            db=db_session,
            enterprise_id=ent_uuid,
            event_type=f"EVENT_{i}",
            entity_type="SYSTEM",
            entity_id=None,
            actor_type=ActorTypeEnum.SYSTEM,
            actor_id=None,
            payload={"index": i},
        )

    # Reconcile since sequence 2
    resp = await client.get(
        f"/api/v1/enterprises/{ent_id}/events?since_sequence=2&limit=10",
        headers=headers,
    )
    assert resp.status_code == status.HTTP_200_OK
    data = resp.json()
    assert data["enterprise_id"] == ent_id
    assert data["count"] == 3
    assert data["from_sequence"] == 3
    assert data["to_sequence"] == 5
    assert [e["sequence_number"] for e in data["events"]] == [3, 4, 5]


@pytest.mark.asyncio
async def test_real_backend_operation_emits_persisted_event(client: AsyncClient, db_session: AsyncSession):
    ent_id, token, headers, user_id, agents = await _bootstrap_enterprise_for_realtime(client, "emit_founder@example.com")
    assert len(agents) > 0
    agent_id = agents[0]["id"]

    # Command an agent to move in Virtual HQ
    move_resp = await client.post(
        f"/api/v1/enterprises/{ent_id}/virtual-hq/agents/{agent_id}/move",
        json={"target_room_id": "room_boardroom"},
        headers=headers,
    )
    assert move_resp.status_code == status.HTTP_200_OK

    # Query events to verify AGENT_MOVED was persisted
    ent_uuid = uuid.UUID(ent_id)
    stmt = select(EnterpriseEvent).where(
        EnterpriseEvent.enterprise_id == ent_uuid,
        EnterpriseEvent.event_type == "AGENT_MOVED",
    )
    event = (await db_session.execute(stmt)).scalar_one_or_none()
    assert event is not None
    assert event.entity_type == "AGENT"
    assert str(event.entity_id) == agent_id
    assert event.payload["target_room_id"] == "room_boardroom"
    assert event.sequence_number >= 1


@pytest.mark.asyncio
async def test_websocket_authorization_and_subscriptions(client: AsyncClient, db_session: AsyncSession):
    ent_id, token, headers, user_id, _ = await _bootstrap_enterprise_for_realtime(client, "ws_founder@example.com")

    # Register a second unrelated user
    reg2 = (await client.post(
        "/api/v1/auth/register",
        json={"email": "hacker@example.com", "password": "Password123!Secure", "full_name": "Intruder"},
    )).json()
    intruder_token = reg2["access_token"]

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    sync_client = TestClient(app)

    # 1. Missing token -> ERROR frame + close with 4401
    with sync_client.websocket_connect(f"/ws/enterprises/{ent_id}") as ws:
        err = ws.receive_json()
        assert err["type"] == "ERROR"
        assert err["code"] == "UNAUTHORIZED"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 4401

    # 2. Invalid token -> ERROR frame + close with 4401
    with sync_client.websocket_connect(f"/ws/enterprises/{ent_id}?token=invalid.jwt.token") as ws:
        err = ws.receive_json()
        assert err["type"] == "ERROR"
        assert err["code"] == "INVALID_TOKEN"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 4401

    # 3. Foreign user attempting to subscribe to owner's enterprise -> 4403 Forbidden
    with sync_client.websocket_connect(f"/ws/enterprises/{ent_id}?token={intruder_token}") as ws:
        err = ws.receive_json()
        assert err["type"] == "ERROR"
        assert err["code"] == "FORBIDDEN"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 4403

    # 4. Valid Owner connects -> Receives SUBSCRIBED frame
    with sync_client.websocket_connect(f"/ws/enterprises/{ent_id}?token={token}") as ws:
        frame = ws.receive_json()
        assert frame["type"] == "SUBSCRIBED"
        assert frame["enterprise_id"] == ent_id

        # Send PING, receive PONG
        ws.send_json({"type": "PING"})
        pong = ws.receive_json()
        assert pong["type"] == "PONG"


@pytest.mark.asyncio
async def test_websocket_reconnection_replay(client: AsyncClient, db_session: AsyncSession):
    ent_id, token, headers, user_id, _ = await _bootstrap_enterprise_for_realtime(client, "replay_founder@example.com")
    ent_uuid = uuid.UUID(ent_id)

    # Seed 4 historical events
    for i in range(1, 5):
        await EventDispatcher.publish_event(
            db=db_session,
            enterprise_id=ent_uuid,
            event_type="HISTORICAL_EVENT",
            entity_type="SYSTEM",
            entity_id=None,
            actor_type=ActorTypeEnum.SYSTEM,
            actor_id=None,
            payload={"index": i},
        )

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    sync_client = TestClient(app)

    # Client reconnects having missed events after sequence 2
    with sync_client.websocket_connect(f"/ws/enterprises/{ent_id}?token={token}&last_sequence_number=2") as ws:
        # Expect REPLAY_START
        start_frame = ws.receive_json()
        assert start_frame["type"] == "REPLAY_START"
        assert start_frame["from_sequence"] == 3
        assert start_frame["to_sequence"] == 4
        assert start_frame["count"] == 2

        # Expect Event 3
        e3_frame = ws.receive_json()
        assert e3_frame["type"] == "EVENT"
        assert e3_frame["event"]["sequence_number"] == 3

        # Expect Event 4
        e4_frame = ws.receive_json()
        assert e4_frame["type"] == "EVENT"
        assert e4_frame["event"]["sequence_number"] == 4

        # Expect REPLAY_COMPLETE
        complete_frame = ws.receive_json()
        assert complete_frame["type"] == "REPLAY_COMPLETE"
        assert complete_frame["replayed_count"] == 2

        # Expect SUBSCRIBED frame
        sub_frame = ws.receive_json()
        assert sub_frame["type"] == "SUBSCRIBED"
        assert sub_frame["current_sequence"] == 4
