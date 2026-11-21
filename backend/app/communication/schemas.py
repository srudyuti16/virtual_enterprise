from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

from app.models import ActorTypeEnum, MessageScopeEnum


class MessageCreateRequest(BaseModel):
    task_id: Optional[UUID] = None
    department_id: Optional[UUID] = None
    scope: MessageScopeEnum = MessageScopeEnum.DIRECT
    recipient_type: Optional[ActorTypeEnum] = None
    recipient_id: Optional[UUID] = None
    content: str = Field(..., min_length=1)
    structured_data: Dict[str, Any] = Field(default_factory=dict)
    parent_message_id: Optional[UUID] = None


class MessageResponse(BaseModel):
    id: UUID
    enterprise_id: UUID
    task_id: Optional[UUID] = None
    department_id: Optional[UUID] = None
    scope: MessageScopeEnum
    sender_type: ActorTypeEnum
    sender_id: UUID
    sender_name: Optional[str] = None
    recipient_type: Optional[ActorTypeEnum] = None
    recipient_id: Optional[UUID] = None
    recipient_name: Optional[str] = None
    content: str
    structured_data: Dict[str, Any]
    is_read: bool
    read_at: Optional[datetime] = None
    parent_message_id: Optional[UUID] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MessageThreadResponse(BaseModel):
    parent: MessageResponse
    replies: List[MessageResponse]


class MarkMessagesReadRequest(BaseModel):
    message_ids: List[UUID] = Field(..., min_length=1)
