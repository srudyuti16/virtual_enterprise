import enum
from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


class HealthStatusEnum(str, enum.Enum):
    EXCELLENT = "EXCELLENT"
    HEALTHY = "HEALTHY"
    NEEDS_ATTENTION = "NEEDS_ATTENTION"
    CRITICAL = "CRITICAL"


class OperationalStateEnum(str, enum.Enum):
    ACTIVE = "ACTIVE"
    PAUSED_BY_FOUNDER = "PAUSED_BY_FOUNDER"


class ExecutiveActionType(str, enum.Enum):
    PAUSE_ENTERPRISE = "PAUSE_ENTERPRISE"
    RESUME_ENTERPRISE = "RESUME_ENTERPRISE"
    APPROVE_TASK = "APPROVE_TASK"
    REJECT_TASK = "REJECT_TASK"
    CREATE_PROJECT = "CREATE_PROJECT"
    CREATE_TASK = "CREATE_TASK"
    PAUSE_AGENT = "PAUSE_AGENT"
    RESUME_AGENT = "RESUME_AGENT"
    BROADCAST_MESSAGE = "BROADCAST_MESSAGE"
    QUERY_METRICS = "QUERY_METRICS"
    UNKNOWN = "UNKNOWN"


class BusinessHealthMetric(BaseModel):
    overall_score: float
    health_status: HealthStatusEnum
    system_operational_state: OperationalStateEnum
    task_completion_rate: float
    tasks_total: int
    tasks_completed: int
    tasks_in_progress: int
    tasks_blocked: int
    tasks_under_review: int
    budget_allocated: float
    budget_spent: float
    budget_utilization_rate: float
    active_agents_count: int
    total_agents_count: int


class DepartmentWorkforceMetric(BaseModel):
    department_id: UUID
    department_code: str
    department_name: str
    agents_count: int
    by_status: Dict[str, int]


class WorkforceStatistics(BaseModel):
    total_agents: int
    active_agents: int
    paused_agents: int
    failed_agents: int
    by_department: List[DepartmentWorkforceMetric]
    by_level: Dict[str, int]
    by_status: Dict[str, int]


class ProjectProgressMetric(BaseModel):
    id: UUID
    name: str
    status: str
    completion_percentage: float
    tasks_total: int
    tasks_completed: int
    tasks_in_progress: int
    budget_allocated: float
    budget_spent: float
    target_deadline: Optional[datetime] = None


class DepartmentPerformanceMetric(BaseModel):
    id: UUID
    code: str
    name: str
    agents_count: int
    tasks_total: int
    tasks_completed: int
    tasks_in_progress: int
    tasks_blocked: int
    completion_rate: float


class ActivityFeedItem(BaseModel):
    id: str
    source_type: str
    actor_type: str
    actor_name: str
    action: str
    description: str
    entity_type: str
    entity_id: Optional[str] = None
    timestamp: datetime
    metadata: Dict[str, Any] = Field(default_factory=dict)


class PendingApprovalItem(BaseModel):
    id: str
    approval_type: str
    title: str
    description: str
    priority: str
    requested_by: str
    agent_id: Optional[UUID] = None
    task_id: Optional[UUID] = None
    proposed_payload: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class ExecutiveOverviewResponse(BaseModel):
    enterprise_id: UUID
    enterprise_name: str
    stage: str
    business_health: BusinessHealthMetric
    workforce_statistics: WorkforceStatistics
    project_progress: List[ProjectProgressMetric]
    department_performance: List[DepartmentPerformanceMetric]
    pending_approvals_count: int
    recent_activity: List[ActivityFeedItem]

    model_config = ConfigDict(from_attributes=True)


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(APPROVE|REJECT|MODIFY)$")
    comment: Optional[str] = None
    modified_payload: Optional[Dict[str, Any]] = None


class CompanyPauseRequest(BaseModel):
    pause: bool
    reason: Optional[str] = None


class StructuredExecutiveAction(BaseModel):
    action_type: ExecutiveActionType
    parameters: Dict[str, Any] = Field(default_factory=dict)
    explanation: str
    requires_confirmation: bool = False
    executed: bool = False
    execution_result: Optional[Dict[str, Any]] = None


class CommandBarParseRequest(BaseModel):
    instruction: str = Field(..., min_length=1)
    execute_immediately: bool = False


class CommandBarExecuteRequest(BaseModel):
    action: StructuredExecutiveAction
