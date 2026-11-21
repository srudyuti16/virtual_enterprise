from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid
from pydantic import BaseModel, ConfigDict, Field


class BaseIntelligenceSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class DepartmentRecommendation(BaseModel):
    code: str = Field(description="Unique department code, e.g., CORE_ENG, GROWTH, REG_COMPLIANCE")
    name: str = Field(description="Descriptive department name")
    rationale: str = Field(description="Specific reasoning why this department is required for this unique business")
    suggested_roles: List[str] = Field(description="Key specialist roles needed within this department")
    priority: str = Field(default="HIGH", description="CRITICAL, HIGH, MEDIUM, LOW")
    key_responsibilities: List[str] = Field(description="Core operational mandates and deliverables")


class OperationalCapability(BaseModel):
    name: str = Field(description="Name of the capability, e.g., Automated Risk Underwriting")
    description: str = Field(description="Operational scope and technical requirements")
    priority: str = Field(default="HIGH", description="CRITICAL, HIGH, MEDIUM, LOW")
    owning_department_code: str = Field(description="Code of the department owning this capability")


class DependencyMap(BaseModel):
    capability_or_department: str = Field(description="The dependent capability or department")
    depends_on: str = Field(description="The prerequisite capability or department")
    reason: str = Field(description="Why this dependency exists and the risk if blocked")


class RiskAssumption(BaseModel):
    type: str = Field(default="ASSUMPTION", description="ASSUMPTION, UNCERTAINTY, or RISK")
    description: str = Field(description="Description of the risk, assumption, or uncertainty")
    impact: str = Field(default="MEDIUM", description="HIGH, MEDIUM, or LOW")
    mitigation_strategy: str = Field(description="Proposed mitigation or validation action")


class StructuredBusinessBlueprint(BaseModel):
    industry: str = Field(description="Refined industry classification and market category")
    business_model: str = Field(description="Monetization and business architecture, e.g., B2B Enterprise SaaS")
    target_audience: List[str] = Field(description="Key customer segments, user personas, or ICP definitions")
    strategic_objectives: List[str] = Field(description="Top 3-5 strategic goals and corporate milestones")
    executive_summary: str = Field(description="Comprehensive synthesis of the business architecture")
    required_departments: List[DepartmentRecommendation] = Field(description="Tailor-made departments without generic templates")
    operational_capabilities: List[OperationalCapability] = Field(description="Essential business capabilities prioritized")
    dependencies: List[DependencyMap] = Field(description="Inter-capability and inter-departmental dependencies")
    assumptions_and_uncertainties: List[RiskAssumption] = Field(description="Key hypotheses, assumptions, and critical risks")


class AnalysisGenerateRequest(BaseModel):
    business_description: Optional[str] = Field(None, description="Optional custom or updated business description to analyze")
    model: Optional[str] = Field(None, description="Optional LLM model override")
    temperature: Optional[float] = Field(0.2, ge=0.0, le=1.0)


class AnalysisUpdateRequest(BaseModel):
    blueprint: StructuredBusinessBlueprint = Field(description="Modified structured business blueprint")


class AnalysisApproveRequest(BaseModel):
    apply_to_enterprise: bool = Field(default=True, description="Whether to update the enterprise profile with approved blueprint data")


class BusinessAnalysisResponse(BaseIntelligenceSchema):
    id: uuid.UUID
    enterprise_id: uuid.UUID
    version: int
    status: str
    blueprint_data: Dict[str, Any]
    founder_modifications: Dict[str, Any]
    llm_provider: str
    model_name: str
    prompt_tokens: int
    completion_tokens: int
    approved_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
