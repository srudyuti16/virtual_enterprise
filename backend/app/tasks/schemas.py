import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models import (
    ActorTypeEnum,
    ProjectStatusEnum,
    TaskDependencyTypeEnum,
    TaskPriorityEnum,
    TaskStatusEnum,
)


# ==============================================================================
# PROJECT SCHEMAS
# ==============================================================================

class ProjectCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    description: Optional[str] = None
    target_deadline: Optional[datetime] = None
    budget_allocated: float = Field(default=0.0, ge=0.0)
    status: ProjectStatusEnum = ProjectStatusEnum.PLANNING


class ProjectUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    status: Optional[ProjectStatusEnum] = None
    target_deadline: Optional[datetime] = None
    budget_allocated: Optional[float] = Field(default=None, ge=0.0)
    budget_spent: Optional[float] = Field(default=None, ge=0.0)


class ProjectResponse(BaseModel):
    id: uuid.UUID
    enterprise_id: uuid.UUID
    name: str
    description: Optional[str]
    status: ProjectStatusEnum
    target_deadline: Optional[datetime]
    budget_allocated: float
    budget_spent: float
    total_tasks: int = 0
    completed_tasks: int = 0
    progress_percentage: float = 0.0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# TASK DEPENDENCY SCHEMAS
# ==============================================================================

class TaskDependencyCreateRequest(BaseModel):
    depends_on_task_id: uuid.UUID
    dependency_type: TaskDependencyTypeEnum = TaskDependencyTypeEnum.BLOCKING


class TaskDependencyResponse(BaseModel):
    id: uuid.UUID
    task_id: uuid.UUID
    depends_on_task_id: uuid.UUID
    depends_on_task_title: Optional[str] = None
    depends_on_task_status: Optional[TaskStatusEnum] = None
    dependency_type: TaskDependencyTypeEnum
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# TASK SCHEMAS
# ==============================================================================

class TaskCreateRequest(BaseModel):
    project_id: Optional[uuid.UUID] = None
    department_id: Optional[uuid.UUID] = None
    assigned_agent_id: Optional[uuid.UUID] = None
    title: str = Field(..., min_length=2, max_length=512)
    description: Optional[str] = Field(default="")
    priority: TaskPriorityEnum = TaskPriorityEnum.MEDIUM
    deadline: Optional[datetime] = None
    requires_approval: bool = False
    input_artifacts: Dict[str, Any] = Field(default_factory=dict)
    dependency_task_ids: List[uuid.UUID] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def normalize_fields(cls, data: Any):
        if isinstance(data, dict):
            if "dependency_ids" in data and "dependency_task_ids" not in data:
                data["dependency_task_ids"] = data["dependency_ids"]
        return data


class TaskUpdateRequest(BaseModel):
    project_id: Optional[uuid.UUID] = None
    department_id: Optional[uuid.UUID] = None
    assigned_agent_id: Optional[uuid.UUID] = None
    title: Optional[str] = Field(default=None, min_length=3, max_length=512)
    description: Optional[str] = Field(default=None, min_length=5)
    priority: Optional[TaskPriorityEnum] = None
    status: Optional[TaskStatusEnum] = None
    deadline: Optional[datetime] = None
    requires_approval: Optional[bool] = None
    input_artifacts: Optional[Dict[str, Any]] = None
    output_artifacts: Optional[Dict[str, Any]] = None


class TaskReviewRequest(BaseModel):
    action: str = Field(..., description="'submit' (deliverables), 'approve' (complete), or 'request_changes' (revisions)")
    output_artifacts: Optional[Dict[str, Any]] = None
    deliverables: Optional[Dict[str, Any]] = None
    review_notes: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def normalize_deliverables(cls, data: Any):
        if isinstance(data, dict):
            if "deliverables" in data and "output_artifacts" not in data:
                data["output_artifacts"] = data["deliverables"]
        return data


class TaskStatusTransitionRequest(BaseModel):
    target_status: TaskStatusEnum
    note: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def normalize_target_status(cls, data: Any):
        if isinstance(data, dict):
            if "status" in data and "target_status" not in data:
                data["target_status"] = data["status"]
            if "reason" in data and "note" not in data:
                data["note"] = data["reason"]
        return data


class TaskHistoryItem(BaseModel):
    timestamp: str
    from_status: Optional[str]
    to_status: str
    action: str
    note: Optional[str] = None
    actor: str


class TaskSummaryResponse(BaseModel):
    id: uuid.UUID
    enterprise_id: uuid.UUID
    project_id: Optional[uuid.UUID]
    project_name: Optional[str] = None
    department_id: uuid.UUID
    department_code: str
    assigned_agent_id: Optional[uuid.UUID]
    assigned_agent_name: Optional[str] = None
    assigned_agent_callsign: Optional[str] = None
    title: str
    status: TaskStatusEnum
    priority: TaskPriorityEnum
    requires_approval: bool
    deadline: Optional[datetime]
    blocking_dependencies_count: int = 0
    unsatisfied_dependencies_count: int = 0
    has_output_artifacts: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TaskDetailResponse(BaseModel):
    id: uuid.UUID
    enterprise_id: uuid.UUID
    project_id: Optional[uuid.UUID]
    project_name: Optional[str] = None
    department_id: uuid.UUID
    department_code: str
    department_name: str
    assigned_agent_id: Optional[uuid.UUID]
    assigned_agent_name: Optional[str] = None
    assigned_agent_callsign: Optional[str] = None
    assigned_agent_avatar: Optional[str] = None
    created_by_actor_type: ActorTypeEnum
    created_by_actor_id: uuid.UUID
    title: str
    description: str
    status: TaskStatusEnum
    priority: TaskPriorityEnum
    depth: int
    requires_approval: bool
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None
    review_notes: Optional[str] = None
    input_artifacts: Dict[str, Any]
    output_artifacts: Dict[str, Any]
    deliverables: Dict[str, Any] = Field(default_factory=dict)
    error_details: Optional[Dict[str, Any]]
    deadline: Optional[datetime]
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    dependencies: List[TaskDependencyResponse] = []
    dependents: List[TaskDependencyResponse] = []
    history: List[Dict[str, Any]] = []
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# KANBAN BOARD SCHEMAS
# ==============================================================================

class KanbanColumn(BaseModel):
    status: TaskStatusEnum
    title: str
    tasks: List[TaskSummaryResponse]
    total_count: int


class KanbanBoardResponse(BaseModel):
    enterprise_id: uuid.UUID
    project_id: Optional[uuid.UUID] = None
    columns: List[KanbanColumn]
    total_tasks: int
