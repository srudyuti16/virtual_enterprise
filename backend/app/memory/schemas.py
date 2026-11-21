from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

from app.models import MemoryTypeEnum, MemoryAccessLevelEnum


class MemoryCreateRequest(BaseModel):
    agent_id: Optional[UUID] = None
    memory_type: MemoryTypeEnum = MemoryTypeEnum.EPISODIC
    source_task_id: Optional[UUID] = None
    title: str = Field(..., min_length=1, max_length=255)
    content: str = Field(..., min_length=1)
    context_tags: List[str] = Field(default_factory=list)
    importance_score: float = Field(default=1.0, ge=0.0, le=5.0)
    access_level: MemoryAccessLevelEnum = MemoryAccessLevelEnum.OPERATIONAL
    metadata_payload: Dict[str, Any] = Field(default_factory=dict)


class MemoryUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    content: Optional[str] = Field(None, min_length=1)
    context_tags: Optional[List[str]] = None
    importance_score: Optional[float] = Field(None, ge=0.0, le=5.0)
    access_level: Optional[MemoryAccessLevelEnum] = None
    metadata_payload: Optional[Dict[str, Any]] = None


class MemoryResponse(BaseModel):
    id: UUID
    enterprise_id: UUID
    agent_id: Optional[UUID] = None
    memory_type: MemoryTypeEnum
    source_task_id: Optional[UUID] = None
    title: str
    content: str
    context_tags: List[str]
    importance_score: float
    access_level: MemoryAccessLevelEnum
    metadata_payload: Dict[str, Any]
    created_at: datetime
    updated_at: datetime
    relevance_score: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)


class MemorySearchRequest(BaseModel):
    query: Optional[str] = None
    tags: Optional[List[str]] = None
    memory_type: Optional[MemoryTypeEnum] = None
    agent_id: Optional[UUID] = None
    max_access_level: Optional[MemoryAccessLevelEnum] = None
    limit: int = Field(default=10, ge=1, le=50)


class WorkingMemoryState(BaseModel):
    task_id: UUID
    agent_id: UUID
    scratchpad: Dict[str, Any] = Field(default_factory=dict)
    notes: List[str] = Field(default_factory=list)
    updated_at: datetime
