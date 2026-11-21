import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models import AgentStatusEnum


class AgentScopedPermissions(BaseModel):
    """Scoped operational security and budget permissions for an AI agent instance."""
    approval_threshold_usd: float = Field(
        default=50.0,
        ge=0.0,
        description="Expense or commitment limit requiring CEO/Founder approval above this USD amount.",
    )
    max_daily_budget_usd: float = Field(
        default=100.0,
        ge=0.0,
        description="Maximum cumulative LLM/tool spending allowed per 24 hours.",
    )
    can_delegate_tasks: bool = Field(
        default=True,
        description="Whether this agent is authorized to decompose and assign tasks to subordinate agents.",
    )
    can_hire_subordinates: bool = Field(
        default=False,
        description="Whether this agent can request or spawn dynamic sub-agents.",
    )
    requires_founder_approval: bool = Field(
        default=False,
        description="Enforces human founder approval for all state-mutating actions.",
    )
    allowed_scopes: List[str] = Field(
        default_factory=lambda: ["read_department", "write_task", "inter_agent_message"],
        description="Explicit OAuth-style permission scopes.",
    )


class AgentToolAccess(BaseModel):
    """Tool execution whitelist and blacklist for an AI agent instance."""
    allowed_tools: List[str] = Field(
        default_factory=lambda: ["file_reader", "web_search", "document_summarizer"],
        description="Tools the agent is permitted to execute in its sandbox runtime.",
    )
    denied_tools: List[str] = Field(
        default_factory=lambda: ["shell_exec", "db_drop", "credential_export"],
        description="Explicitly denied tools taking strict precedence over allowed tools.",
    )

    @field_validator("allowed_tools")
    @classmethod
    def validate_tools_no_conflict(cls, v: List[str]) -> List[str]:
        return [tool.strip() for tool in v if tool.strip()]


class AgentLLMConfig(BaseModel):
    """LLM inference configuration for an agent."""
    provider: str = Field(default="ollama", description="LLM provider: ollama, mock, etc.")
    model_name: str = Field(default="llama3.1:latest", description="Target model identifier.")
    temperature: float = Field(default=0.7, ge=0.0, le=2.0, description="Sampling temperature.")
    max_tokens: int = Field(default=4096, ge=128, le=32768, description="Max generation tokens.")


class AgentProvisionRequest(BaseModel):
    """Request to batch-convert an approved organizational hierarchy into persistent AI agent instances."""
    org_hierarchy_id: Optional[uuid.UUID] = Field(
        default=None,
        description="Specific approved organization version ID. Defaults to latest approved.",
    )
    default_model: Optional[str] = Field(
        default=None,
        description="Optional model override for all provisioned agents.",
    )
    default_provider: Optional[str] = Field(
        default="ollama",
        description="LLM provider backend.",
    )


class AgentCreateRequest(BaseModel):
    """Manual single agent creation request."""
    department_id: uuid.UUID
    role_id: uuid.UUID
    supervisor_agent_id: Optional[uuid.UUID] = None
    name: str = Field(..., min_length=2, max_length=255)
    callsign: Optional[str] = Field(default=None, max_length=100)
    avatar_url: Optional[str] = None
    system_prompt: Optional[str] = None
    capabilities: List[str] = Field(default_factory=list)
    llm_config: Optional[AgentLLMConfig] = None
    tool_access: Optional[AgentToolAccess] = None
    scoped_permissions: Optional[AgentScopedPermissions] = None
    kpis: List[str] = Field(default_factory=list)


class AgentUpdateRequest(BaseModel):
    """Partial update for agent configuration, persona, instructions, tools, or permissions."""
    name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    callsign: Optional[str] = Field(default=None, max_length=100)
    avatar_url: Optional[str] = None
    system_prompt: Optional[str] = None
    capabilities: Optional[List[str]] = None
    supervisor_agent_id: Optional[uuid.UUID] = None
    llm_config: Optional[AgentLLMConfig] = None
    tool_access: Optional[AgentToolAccess] = None
    scoped_permissions: Optional[AgentScopedPermissions] = None
    kpis: Optional[List[str]] = None


class AgentLifecycleTransitionRequest(BaseModel):
    """Agent lifecycle state mutation request."""
    action: str = Field(
        ...,
        description="Lifecycle action: 'activate', 'pause', 'resume', 'terminate', 'reset', 'recommission'",
    )
    reason: Optional[str] = Field(
        default=None,
        description="Optional rationale for this lifecycle transition.",
    )


class AgentSupervisorBrief(BaseModel):
    """Brief summary of an agent's manager or subordinate."""
    id: uuid.UUID
    name: str
    callsign: str
    role_title: str
    status: AgentStatusEnum


class AgentSummaryResponse(BaseModel):
    """Agent summary representation for directory listing."""
    id: uuid.UUID
    enterprise_id: uuid.UUID
    department_id: uuid.UUID
    department_code: str
    department_name: str
    role_id: uuid.UUID
    role_title: str
    role_level: str
    supervisor_agent_id: Optional[uuid.UUID]
    supervisor_name: Optional[str]
    name: str
    callsign: str
    avatar_url: Optional[str]
    status: AgentStatusEnum
    model_name: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AgentDetailResponse(BaseModel):
    """Complete detailed profile of an AI Employee."""
    id: uuid.UUID
    enterprise_id: uuid.UUID
    department_id: uuid.UUID
    department_code: str
    department_name: str
    role_id: uuid.UUID
    role_title: str
    role_level: str
    supervisor_agent_id: Optional[uuid.UUID]
    supervisor: Optional[AgentSupervisorBrief]
    subordinates: List[AgentSupervisorBrief]
    name: str
    callsign: str
    avatar_url: Optional[str]
    system_prompt: str
    status: AgentStatusEnum
    llm_provider: str
    model_name: str
    temperature: float
    max_tokens: int
    capabilities: List[str]
    memory_reference: str
    tool_access: AgentToolAccess
    scoped_permissions: AgentScopedPermissions
    kpis: List[str]
    lifecycle_history: List[Dict[str, Any]]
    total_tokens_consumed: int
    total_cost_accrued: float
    current_task_id: Optional[uuid.UUID]
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AgentRuntimeConfig(BaseModel):
    """Runtime configuration payload loaded on-demand by the shared execution runtime."""
    agent_id: uuid.UUID
    enterprise_id: uuid.UUID
    name: str
    callsign: str
    role_title: str
    department_code: str
    system_prompt: str
    memory_reference: str
    llm_provider: str
    model_name: str
    temperature: float
    max_tokens: int
    allowed_tools: List[str]
    denied_tools: List[str]
    approval_threshold_usd: float
    max_daily_budget_usd: float
    can_delegate_tasks: bool
    requires_founder_approval: bool
