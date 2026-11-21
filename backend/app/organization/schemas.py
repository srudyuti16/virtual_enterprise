from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid
from pydantic import BaseModel, ConfigDict, Field, field_validator


class BaseOrgSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class OrgRole(BaseModel):
    role_id: str = Field(description="Unique identifier in screaming snake case, e.g. CEO, VP_ENG, LEAD_AI")
    title: str = Field(description="Official executive or operational title, e.g. Chief Executive Officer")
    department_code: str = Field(description="Code of the department this role belongs to or EXECUTIVE")
    level: str = Field(default="OPERATIONAL", description="EXECUTIVE, MANAGERIAL, or OPERATIONAL")
    reports_to: Optional[str] = Field(default=None, description="role_id of superior. None ONLY for root position (CEO)")
    responsibilities: List[str] = Field(default_factory=list, description="Core responsibilities and operational remit")
    deliverables: List[str] = Field(default_factory=list, description="Concrete recurring or strategic deliverables")
    skills: List[str] = Field(default_factory=list, description="Key functional, technical, and domain capabilities")
    tools: List[str] = Field(default_factory=list, description="Operational software, SDKs, and environments utilized")
    kpis: List[str] = Field(default_factory=list, description="Key Performance Indicators and success metrics")
    is_consolidated: bool = Field(default=False, description="True if role consolidates multiple duties for lean stages")
    explanation: str = Field(default="", description="Strategic rationale for role existence and hierarchy placement")

    @field_validator("role_id")
    @classmethod
    def clean_role_id(cls, v: str) -> str:
        cleaned = v.strip().upper()
        if not cleaned:
            raise ValueError("role_id cannot be empty")
        return cleaned


class OrgDepartment(BaseModel):
    code: str = Field(description="Unique department code, e.g. CORE_ENG, GROWTH, OPERATIONS")
    name: str = Field(description="Department name, e.g. Core Engineering & Architecture")
    purpose: str = Field(description="Strategic mandate and departmental mission")
    budget_percentage: float = Field(default=0.0, ge=0.0, le=100.0, description="Recommended budget allocation percentage")
    head_role_id: Optional[str] = Field(default=None, description="role_id of executive or lead managing this department")

    @field_validator("code")
    @classmethod
    def clean_code(cls, v: str) -> str:
        return v.strip().upper()


class ConsolidationAdvice(BaseModel):
    stage: str = Field(description="IDEATION, MVP, EARLY_STAGE, GROWTH, SCALE")
    recommendation: str = Field(description="Strategic consolidation or expansion recommendation")
    consolidated_roles: List[str] = Field(default_factory=list, description="Role IDs affected by consolidation")


class StructuredOrgHierarchy(BaseModel):
    departments: List[OrgDepartment] = Field(description="Dynamic business departments")
    roles: List[OrgRole] = Field(description="All organizational roles from root CEO to operational contributors")
    consolidation_summary: Optional[str] = Field(default=None, description="Executive summary of role consolidation")
    consolidation_recommendations: List[ConsolidationAdvice] = Field(
        default_factory=list, description="Stage-specific consolidation recommendations"
    )
    stage_adaptations: Optional[str] = Field(default=None, description="How the org structure is adapted to the company stage")


class OrgGenerateRequest(BaseModel):
    blueprint_id: Optional[uuid.UUID] = Field(None, description="Optional business blueprint version ID to base org on")
    target_stage: Optional[str] = Field(None, description="Override stage (e.g. IDEATION, MVP, EARLY_STAGE, GROWTH, SCALE)")
    model: Optional[str] = Field(None, description="Optional LLM model override")
    temperature: Optional[float] = Field(0.2, ge=0.0, le=1.0)


class OrgUpdateRequest(BaseModel):
    org_data: StructuredOrgHierarchy = Field(description="Modified organizational hierarchy")


class OrgApproveRequest(BaseModel):
    sync_to_departments: bool = Field(default=True, description="Sync approved org departments and roles into relational database tables")


class OrganizationResponse(BaseOrgSchema):
    id: uuid.UUID
    enterprise_id: uuid.UUID
    blueprint_id: Optional[uuid.UUID] = None
    version: int
    status: str
    org_data: Dict[str, Any]
    founder_modifications: Dict[str, Any]
    llm_provider: str
    model_name: str
    approved_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


# React Flow Visualization Schemas
class ReactFlowPosition(BaseModel):
    x: float
    y: float


class ReactFlowNode(BaseModel):
    id: str
    type: str = "orgRoleNode"
    position: ReactFlowPosition
    data: Dict[str, Any]


class ReactFlowEdge(BaseModel):
    id: str
    source: str
    target: str
    type: str = "smoothstep"
    animated: bool = True
    label: Optional[str] = "reports to"
    style: Optional[Dict[str, Any]] = None


class ReactFlowOrgGraph(BaseModel):
    nodes: List[ReactFlowNode]
    edges: List[ReactFlowEdge]
    root_role_id: str
    total_roles: int
    total_departments: int
