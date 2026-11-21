import uuid
from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class RealtimeEventType(str, Enum):
    # Agent Lifecycle & Movement
    AGENT_STATUS_CHANGED = "AGENT_STATUS_CHANGED"
    AGENT_MOVED = "AGENT_MOVED"
    AGENT_UPDATED = "AGENT_UPDATED"

    # Tasks & Execution
    TASK_CREATED = "TASK_CREATED"
    TASK_UPDATED = "TASK_UPDATED"
    TASK_STATUS_CHANGED = "TASK_STATUS_CHANGED"
    TASK_ASSIGNED = "TASK_ASSIGNED"

    # Governance & Approvals
    APPROVAL_REQUESTED = "APPROVAL_REQUESTED"
    APPROVAL_DECIDED = "APPROVAL_DECIDED"

    # Enterprise Controls
    ENTERPRISE_PAUSED = "ENTERPRISE_PAUSED"
    ENTERPRISE_RESUMED = "ENTERPRISE_RESUMED"

    # Communication
    MESSAGE_SENT = "MESSAGE_SENT"


class RealtimeEventResponse(BaseModel):
    id: uuid.UUID
    enterprise_id: uuid.UUID
    sequence_number: int
    event_type: str
    entity_type: str
    entity_id: Optional[uuid.UUID] = None
    actor_type: str
    actor_id: Optional[uuid.UUID] = None
    payload: Dict[str, Any] = Field(default_factory=dict)
    correlation_id: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ReplayEventsResponse(BaseModel):
    enterprise_id: uuid.UUID
    from_sequence: int
    to_sequence: int
    count: int
    events: List[RealtimeEventResponse]


class ClientMessageType(str, Enum):
    SUBSCRIBE = "SUBSCRIBE"
    PING = "PING"
    ACK = "ACK"


class ServerMessageType(str, Enum):
    EVENT = "EVENT"
    SUBSCRIBED = "SUBSCRIBED"
    PONG = "PONG"
    REPLAY_START = "REPLAY_START"
    REPLAY_COMPLETE = "REPLAY_COMPLETE"
    ERROR = "ERROR"
