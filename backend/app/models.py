import enum
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    JSON,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator, CHAR

from app.database import Base


# Universal UUID Type that gracefully supports PostgreSQL native UUID and SQLite String
class GUID(TypeDecorator):
    """Platform-independent GUID/UUID type.
    Uses PostgreSQL's native UUID type, otherwise uses CHAR(36).
    """
    impl = CHAR
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_UUID(as_uuid=True))
        else:
            return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value, dialect):
        if value is None:
            return value
        elif dialect.name == "postgresql":
            return str(value)
        else:
            if not isinstance(value, uuid.UUID):
                return str(uuid.UUID(str(value)))
            else:
                return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return value
        else:
            if not isinstance(value, uuid.UUID):
                return uuid.UUID(str(value))
            return value


# Enumerations
class AgentStatusEnum(str, enum.Enum):
    CREATED = "CREATED"
    IDLE = "IDLE"
    QUEUED = "QUEUED"
    REASONING = "REASONING"
    EXECUTING_TOOL = "EXECUTING_TOOL"
    AWAITING_APPROVAL = "AWAITING_APPROVAL"
    PAUSED = "PAUSED"
    FAILED = "FAILED"
    TERMINATED = "TERMINATED"


class ProjectStatusEnum(str, enum.Enum):
    PLANNING = "PLANNING"
    ACTIVE = "ACTIVE"
    ON_HOLD = "ON_HOLD"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class TaskStatusEnum(str, enum.Enum):
    BACKLOG = "BACKLOG"
    PENDING_DEPENDENCIES = "PENDING_DEPENDENCIES"
    READY = "READY"
    IN_PROGRESS = "IN_PROGRESS"
    UNDER_REVIEW = "UNDER_REVIEW"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class TaskPriorityEnum(str, enum.Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"
    URGENT_CEO = "URGENT_CEO"


class TaskDependencyTypeEnum(str, enum.Enum):
    BLOCKING = "BLOCKING"
    INFORMATIONAL = "INFORMATIONAL"


class ApprovalStatusEnum(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    MODIFIED = "MODIFIED"
    TIMED_OUT = "TIMED_OUT"


class ActorTypeEnum(str, enum.Enum):
    CEO = "CEO"
    AGENT = "AGENT"
    SYSTEM = "SYSTEM"


class MessageScopeEnum(str, enum.Enum):
    DIRECT = "DIRECT"
    DEPARTMENT = "DEPARTMENT"
    TASK_THREAD = "TASK_THREAD"
    ENTERPRISE_BROADCAST = "ENTERPRISE_BROADCAST"


class MemoryTypeEnum(str, enum.Enum):
    WORKING = "WORKING"
    EPISODIC = "EPISODIC"
    SEMANTIC = "SEMANTIC"


class MemoryAccessLevelEnum(str, enum.Enum):
    OPERATIONAL = "OPERATIONAL"
    MANAGERIAL = "MANAGERIAL"
    EXECUTIVE = "EXECUTIVE"


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


# Models
class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    enterprises: Mapped[List["Enterprise"]] = relationship("Enterprise", back_populates="owner", cascade="all, delete-orphan")


class Enterprise(Base):
    __tablename__ = "enterprises"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    stage: Mapped[str] = mapped_column(String(50), default="MVP", nullable=False)
    industry: Mapped[str] = mapped_column(String(100), default="Technology / Software", nullable=False)
    goals: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    mission_statement: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    founding_charter: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    primary_currency: Mapped[str] = mapped_column(String(3), default="USD")
    global_budget_cap: Mapped[float] = mapped_column(Numeric(14, 2), default=0.00)
    current_burn: Mapped[float] = mapped_column(Numeric(14, 2), default=0.00)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    settings: Mapped[Dict[str, Any]] = mapped_column(
        JSON,
        default=lambda: {
            "require_ceo_approval_default": True,
            "max_concurrent_agents": 25,
            "default_llm_provider": "ollama",
            "default_model": "llama3.1:latest",
        },
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    owner: Mapped[Optional["User"]] = relationship("User", back_populates="enterprises")
    departments: Mapped[List["Department"]] = relationship("Department", back_populates="enterprise", cascade="all, delete-orphan")
    projects: Mapped[List["Project"]] = relationship("Project", back_populates="enterprise", cascade="all, delete-orphan")
    agents: Mapped[List["Agent"]] = relationship("Agent", back_populates="enterprise", cascade="all, delete-orphan")
    tasks: Mapped[List["Task"]] = relationship("Task", back_populates="enterprise", cascade="all, delete-orphan")
    analyses: Mapped[List["BusinessAnalysis"]] = relationship("BusinessAnalysis", back_populates="enterprise", cascade="all, delete-orphan")
    organizations: Mapped[List["OrganizationHierarchy"]] = relationship(
        "OrganizationHierarchy", back_populates="enterprise", cascade="all, delete-orphan", order_by="desc(OrganizationHierarchy.version)"
    )
    memories: Mapped[List["AgentMemory"]] = relationship("AgentMemory", back_populates="enterprise", cascade="all, delete-orphan")
    messages: Mapped[List["AgentMessage"]] = relationship("AgentMessage", back_populates="enterprise", cascade="all, delete-orphan")
    events: Mapped[List["EnterpriseEvent"]] = relationship(
        "EnterpriseEvent", back_populates="enterprise", cascade="all, delete-orphan", order_by="EnterpriseEvent.sequence_number"
    )


class AnalysisStatusEnum(str, enum.Enum):
    GENERATED = "GENERATED"
    MODIFIED = "MODIFIED"
    APPROVED = "APPROVED"
    SUPERSEDED = "SUPERSEDED"


class OrgStatusEnum(str, enum.Enum):
    GENERATED = "GENERATED"
    MODIFIED = "MODIFIED"
    APPROVED = "APPROVED"
    SUPERSEDED = "SUPERSEDED"


class OrganizationHierarchy(Base):
    __tablename__ = "organization_hierarchies"
    __table_args__ = (
        UniqueConstraint("enterprise_id", "version", name="uq_enterprise_org_version"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    blueprint_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("business_analyses.id", ondelete="SET NULL"), nullable=True, index=True)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[OrgStatusEnum] = mapped_column(
        Enum(OrgStatusEnum, native_enum=False), default=OrgStatusEnum.GENERATED, nullable=False, index=True
    )
    org_data: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)
    founder_modifications: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    llm_provider: Mapped[str] = mapped_column(String(50), default="ollama", nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), default="llama3.1:latest", nullable=False)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="organizations")
    blueprint: Mapped[Optional["BusinessAnalysis"]] = relationship("BusinessAnalysis")


class BusinessAnalysis(Base):
    __tablename__ = "business_analyses"
    __table_args__ = (
        UniqueConstraint("enterprise_id", "version", name="uq_enterprise_analysis_version"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[AnalysisStatusEnum] = mapped_column(
        Enum(AnalysisStatusEnum, native_enum=False), default=AnalysisStatusEnum.GENERATED, nullable=False, index=True
    )
    blueprint_data: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)
    founder_modifications: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    llm_provider: Mapped[str] = mapped_column(String(50), default="ollama", nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), default="llama3.1:latest", nullable=False)
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completion_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="analyses")


class Department(Base):
    __tablename__ = "departments"
    __table_args__ = (
        UniqueConstraint("enterprise_id", "code", name="uq_enterprise_department_code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(50), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    budget_allocated: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00)
    budget_spent: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00)
    color_hex: Mapped[str] = mapped_column(String(7), default="#3B82F6")
    office_zone: Mapped[Dict[str, Any]] = mapped_column(
        JSON,
        default=lambda: {"x": 0, "y": 0, "width": 8, "height": 6, "tile_set": "modern_office"},
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    metadata_info: Mapped[Dict[str, Any]] = mapped_column("metadata", JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="departments")
    roles: Mapped[List["DepartmentRole"]] = relationship("DepartmentRole", back_populates="department", cascade="all, delete-orphan")
    agents: Mapped[List["Agent"]] = relationship("Agent", back_populates="department")
    tasks: Mapped[List["Task"]] = relationship("Task", back_populates="department")
    messages: Mapped[List["AgentMessage"]] = relationship("AgentMessage", back_populates="department")


class DepartmentRole(Base):
    __tablename__ = "department_roles"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    department_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("departments.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    level: Mapped[str] = mapped_column(String(50), default="INDIVIDUAL_CONTRIBUTOR")
    responsibilities: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    allowed_tools: Mapped[List[str]] = mapped_column(JSON, default=lambda: ["file_reader", "web_search"])
    denied_tools: Mapped[List[str]] = mapped_column(JSON, default=lambda: ["shell_exec", "db_drop"])
    approval_threshold_usd: Mapped[float] = mapped_column(Numeric(8, 2), default=50.00)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    department: Mapped["Department"] = relationship("Department", back_populates="roles")
    agents: Mapped[List["Agent"]] = relationship("Agent", back_populates="role")


class Agent(Base):
    __tablename__ = "agents"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    department_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False, index=True)
    role_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("department_roles.id", ondelete="RESTRICT"), nullable=False)
    supervisor_agent_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("agents.id", ondelete="SET NULL"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    callsign: Mapped[str] = mapped_column(String(100), default="AGENT", nullable=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    sprite_config: Mapped[Dict[str, Any]] = mapped_column(
        JSON,
        default=lambda: {
            "spritesheet": "agent_male_01",
            "idle_frame": 0,
            "walk_anim": "walk_cycle",
            "work_anim": "type_desk",
        },
    )
    system_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[AgentStatusEnum] = mapped_column(
        Enum(AgentStatusEnum, native_enum=False), default=AgentStatusEnum.CREATED, nullable=False, index=True
    )
    llm_provider: Mapped[str] = mapped_column(String(50), default="ollama", nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), default="llama3.1:latest", nullable=False)
    temperature: Mapped[float] = mapped_column(Numeric(3, 2), default=0.70, nullable=False)
    max_tokens: Mapped[int] = mapped_column(Integer, default=4096)
    capabilities: Mapped[List[str]] = mapped_column(JSON, default=list)
    memory_reference: Mapped[str] = mapped_column(String(255), default="mem_default", nullable=False)
    tool_access: Mapped[Dict[str, Any]] = mapped_column(
        JSON,
        default=lambda: {
            "allowed_tools": ["file_reader", "web_search"],
            "denied_tools": ["shell_exec", "db_drop"],
        },
        nullable=False,
    )
    scoped_permissions: Mapped[Dict[str, Any]] = mapped_column(
        JSON,
        default=lambda: {
            "approval_threshold_usd": 50.0,
            "max_daily_budget_usd": 100.0,
            "can_delegate_tasks": True,
            "requires_founder_approval": False,
        },
        nullable=False,
    )
    kpis: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    lifecycle_history: Mapped[List[Dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    current_task_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    total_tokens_consumed: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    total_cost_accrued: Mapped[float] = mapped_column(Numeric(10, 4), default=0.0000, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="agents")
    department: Mapped["Department"] = relationship("Department", back_populates="agents")
    role: Mapped["DepartmentRole"] = relationship("DepartmentRole", back_populates="agents")
    supervisor: Mapped[Optional["Agent"]] = relationship("Agent", remote_side=[id], back_populates="subordinates")
    subordinates: Mapped[List["Agent"]] = relationship("Agent", back_populates="supervisor")
    checkpoints: Mapped[List["AgentCheckpoint"]] = relationship("AgentCheckpoint", back_populates="agent", cascade="all, delete-orphan")
    memories: Mapped[List["AgentMemory"]] = relationship("AgentMemory", back_populates="agent", cascade="all, delete-orphan")
    task_executions: Mapped[List["TaskExecution"]] = relationship("TaskExecution", back_populates="agent")


class AgentCheckpoint(Base):
    __tablename__ = "agent_checkpoints"
    __table_args__ = (
        UniqueConstraint("agent_id", "thread_id", "checkpoint_id", name="uq_agent_thread_checkpoint"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    agent_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("agents.id", ondelete="CASCADE"), nullable=False, index=True)
    task_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    thread_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    checkpoint_id: Mapped[str] = mapped_column(String(255), nullable=False)
    parent_checkpoint_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    node_name: Mapped[str] = mapped_column(String(100), nullable=False)
    state_blob: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)
    metadata_info: Mapped[Dict[str, Any]] = mapped_column("metadata", JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)

    agent: Mapped["Agent"] = relationship("Agent", back_populates="checkpoints")


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[ProjectStatusEnum] = mapped_column(
        Enum(ProjectStatusEnum, native_enum=False), default=ProjectStatusEnum.ACTIVE, nullable=False, index=True
    )
    target_deadline: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    budget_allocated: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    budget_spent: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="projects")
    tasks: Mapped[List["Task"]] = relationship("Task", back_populates="project")


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("projects.id", ondelete="SET NULL"), nullable=True, index=True)
    department_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False, index=True)
    parent_task_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=True, index=True)
    assigned_agent_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("agents.id", ondelete="SET NULL"), nullable=True, index=True)
    created_by_actor_type: Mapped[ActorTypeEnum] = mapped_column(Enum(ActorTypeEnum, native_enum=False), default=ActorTypeEnum.CEO, nullable=False)
    created_by_actor_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False)
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[TaskStatusEnum] = mapped_column(Enum(TaskStatusEnum, native_enum=False), default=TaskStatusEnum.BACKLOG, nullable=False, index=True)
    priority: Mapped[TaskPriorityEnum] = mapped_column(Enum(TaskPriorityEnum, native_enum=False), default=TaskPriorityEnum.MEDIUM, nullable=False)
    depth: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    input_artifacts: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict)
    output_artifacts: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict)
    error_details: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    deadline: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    review_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    requires_approval: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    approved_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    history: Mapped[List[Dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="tasks")
    project: Mapped[Optional["Project"]] = relationship("Project", back_populates="tasks")
    department: Mapped["Department"] = relationship("Department", back_populates="tasks")
    assigned_agent: Mapped[Optional["Agent"]] = relationship("Agent")
    subtasks: Mapped[List["Task"]] = relationship("Task", cascade="all, delete-orphan")
    executions: Mapped[List["TaskExecution"]] = relationship("TaskExecution", back_populates="task", cascade="all, delete-orphan")
    dependencies: Mapped[List["TaskDependency"]] = relationship("TaskDependency", foreign_keys="[TaskDependency.task_id]", cascade="all, delete-orphan")
    dependents: Mapped[List["TaskDependency"]] = relationship("TaskDependency", foreign_keys="[TaskDependency.depends_on_task_id]", cascade="all, delete-orphan")
    messages: Mapped[List["AgentMessage"]] = relationship("AgentMessage", back_populates="task")


class TaskDependency(Base):
    __tablename__ = "task_dependencies"
    __table_args__ = (
        UniqueConstraint("task_id", "depends_on_task_id", name="uq_task_dependency"),
        CheckConstraint("task_id != depends_on_task_id", name="chk_no_self_dependency"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    task_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    depends_on_task_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    dependency_type: Mapped[TaskDependencyTypeEnum] = mapped_column(
        Enum(TaskDependencyTypeEnum, native_enum=False), default=TaskDependencyTypeEnum.BLOCKING, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    task: Mapped["Task"] = relationship("Task", foreign_keys=[task_id], back_populates="dependencies")
    depends_on_task: Mapped["Task"] = relationship("Task", foreign_keys=[depends_on_task_id], back_populates="dependents")


class TaskExecution(Base):
    __tablename__ = "task_executions"
    __table_args__ = (
        UniqueConstraint("task_id", "run_number", name="uq_task_run"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    task_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    agent_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False, index=True)
    run_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[TaskStatusEnum] = mapped_column(Enum(TaskStatusEnum, native_enum=False), default=TaskStatusEnum.IN_PROGRESS, nullable=False)
    langgraph_thread_id: Mapped[str] = mapped_column(String(255), nullable=False)
    prompt_tokens: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    completion_tokens: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    execution_duration_ms: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    task: Mapped["Task"] = relationship("Task", back_populates="executions")
    agent: Mapped["Agent"] = relationship("Agent", back_populates="task_executions")
    approvals: Mapped[List["GovernanceApproval"]] = relationship("GovernanceApproval", back_populates="task_execution", cascade="all, delete-orphan")


class GovernanceApproval(Base):
    __tablename__ = "governance_approvals"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    task_execution_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("task_executions.id", ondelete="CASCADE"), nullable=False)
    agent_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False, index=True)
    action_type: Mapped[str] = mapped_column(String(100), nullable=False)
    action_description: Mapped[str] = mapped_column(Text, nullable=False)
    proposed_payload: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)
    status: Mapped[ApprovalStatusEnum] = mapped_column(
        Enum(ApprovalStatusEnum, native_enum=False), default=ApprovalStatusEnum.PENDING, nullable=False, index=True
    )
    ceo_comment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    modified_payload: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    task_execution: Mapped["TaskExecution"] = relationship("TaskExecution", back_populates="approvals")
    agent: Mapped["Agent"] = relationship("Agent")


class AgentMemory(Base):
    __tablename__ = "agent_memories"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    agent_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("agents.id", ondelete="CASCADE"), nullable=True, index=True)
    memory_type: Mapped[MemoryTypeEnum] = mapped_column(Enum(MemoryTypeEnum, native_enum=False), default=MemoryTypeEnum.EPISODIC, nullable=False, index=True)
    source_task_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    context_tags: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    importance_score: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    embedding: Mapped[Optional[List[float]]] = mapped_column(JSON, nullable=True)
    access_level: Mapped[MemoryAccessLevelEnum] = mapped_column(Enum(MemoryAccessLevelEnum, native_enum=False), default=MemoryAccessLevelEnum.OPERATIONAL, nullable=False)
    metadata_payload: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="memories")
    agent: Mapped[Optional["Agent"]] = relationship("Agent", back_populates="memories")
    source_task: Mapped[Optional["Task"]] = relationship("Task")


class AgentMessage(Base):
    __tablename__ = "agent_messages"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    task_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True, index=True)
    department_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True)
    scope: Mapped[MessageScopeEnum] = mapped_column(Enum(MessageScopeEnum, native_enum=False), default=MessageScopeEnum.DIRECT, nullable=False, index=True)
    sender_type: Mapped[ActorTypeEnum] = mapped_column(Enum(ActorTypeEnum, native_enum=False), nullable=False)
    sender_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    recipient_type: Mapped[Optional[ActorTypeEnum]] = mapped_column(Enum(ActorTypeEnum, native_enum=False), nullable=True)
    recipient_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True, index=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    structured_data: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    parent_message_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("agent_messages.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)

    # Relationships
    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="messages")
    task: Mapped[Optional["Task"]] = relationship("Task", back_populates="messages")
    department: Mapped[Optional["Department"]] = relationship("Department", back_populates="messages")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    actor_type: Mapped[ActorTypeEnum] = mapped_column(Enum(ActorTypeEnum, native_enum=False), nullable=False)
    actor_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    entity_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    before_state: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    after_state: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    trace_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)


class LLMUsageLedger(Base):
    __tablename__ = "llm_usage_ledgers"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    agent_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False, index=True)
    task_execution_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), ForeignKey("task_executions.id", ondelete="SET NULL"), nullable=True)
    provider: Mapped[str] = mapped_column(String(50), nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), nullable=False)
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completion_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    cost_usd: Mapped[float] = mapped_column(Numeric(10, 6), default=0.000000, nullable=False)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)


class EnterpriseEvent(Base):
    __tablename__ = "enterprise_events"
    __table_args__ = (
        UniqueConstraint("enterprise_id", "sequence_number", name="uq_enterprise_event_seq"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    enterprise_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False, index=True)
    sequence_number: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    event_type: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    entity_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True, index=True)
    actor_type: Mapped[ActorTypeEnum] = mapped_column(Enum(ActorTypeEnum, native_enum=False), nullable=False)
    actor_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    payload: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    correlation_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)

    # Relationships
    enterprise: Mapped["Enterprise"] = relationship("Enterprise", back_populates="events")

