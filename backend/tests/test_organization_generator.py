import uuid
import pytest
from httpx import AsyncClient
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.infrastructure.llm.factory import set_llm_provider
from app.infrastructure.llm.mock import MockLLMProvider
from app.models import Department, DepartmentRole
from app.organization.schemas import OrgRole, OrgDepartment, StructuredOrgHierarchy
from app.organization.validator import HierarchyValidationError, validate_org_hierarchy
from tests.test_business_intelligence import SAMPLE_VALID_BLUEPRINT


VALID_ORG_PAYLOAD = {
    "departments": [
        {
            "code": "CORE_ENG",
            "name": "Core Platform & Infrastructure",
            "purpose": "Build and maintain the core platform and data pipelines",
            "budget_percentage": 50.0,
            "head_role_id": "CTO",
        },
        {
            "code": "GROWTH",
            "name": "Growth & Partnerships",
            "purpose": "Lead customer discovery and business development",
            "budget_percentage": 30.0,
            "head_role_id": "HEAD_OF_GROWTH",
        },
    ],
    "roles": [
        {
            "role_id": "CEO",
            "title": "Chief Executive Officer & Founder",
            "department_code": "EXECUTIVE",
            "level": "EXECUTIVE",
            "reports_to": None,
            "responsibilities": ["Overall strategy", "Capital allocation"],
            "deliverables": ["Company Vision", "Investor Updates"],
            "skills": ["Leadership", "Strategic Planning"],
            "tools": ["VEOS Dashboard", "Financial Tools"],
            "kpis": ["Annual Recurring Revenue", "Gross Margin"],
            "is_consolidated": False,
            "explanation": "Root executive position leading the enterprise.",
        },
        {
            "role_id": "CTO",
            "title": "Chief Technology Officer & Lead Architect",
            "department_code": "CORE_ENG",
            "level": "EXECUTIVE",
            "reports_to": "CEO",
            "responsibilities": ["System architecture", "Engineering management"],
            "deliverables": ["Technical Roadmap", "Architecture Specs"],
            "skills": ["Distributed Systems", "Cloud Infrastructure"],
            "tools": ["Python", "FastAPI", "PostgreSQL", "Docker"],
            "kpis": ["API Latency P99 < 50ms", "System Uptime > 99.9%"],
            "is_consolidated": True,
            "explanation": "Leads technical strategy and directly owns architecture.",
        },
        {
            "role_id": "HEAD_OF_GROWTH",
            "title": "Head of Growth & Customer Acquisition",
            "department_code": "GROWTH",
            "level": "MANAGERIAL",
            "reports_to": "CEO",
            "responsibilities": ["Acquire pilot customers", "Manage sales funnels"],
            "deliverables": ["GTM Strategy", "Weekly Pipeline Review"],
            "skills": ["Enterprise B2B Sales", "Inbound Marketing"],
            "tools": ["HubSpot", "LinkedIn Sales Navigator"],
            "kpis": ["Qualified Pipeline", "Customer Acquisition Cost"],
            "is_consolidated": True,
            "explanation": "Manages initial customer acquisition.",
        },
        {
            "role_id": "SENIOR_BACKEND_ENG",
            "title": "Senior Backend Systems Engineer",
            "department_code": "CORE_ENG",
            "level": "OPERATIONAL",
            "reports_to": "CTO",
            "responsibilities": ["Implement REST and WebSocket APIs", "Optimize SQL queries"],
            "deliverables": ["Production Code", "Unit Test Coverage > 90%"],
            "skills": ["Async Python", "SQLAlchemy", "Alembic"],
            "tools": ["Pytest", "Docker", "Git"],
            "kpis": ["Code Velocity", "Zero P0 Regression Bugs"],
            "is_consolidated": False,
            "explanation": "Core operational contributor reporting to CTO.",
        },
    ],
    "consolidation_summary": "Lean structure combining architecture into CTO role.",
    "consolidation_recommendations": [
        {
            "stage": "MVP",
            "recommendation": "Consolidate DevOps into CTO role.",
            "consolidated_roles": ["CTO", "LEAD_ARCHITECT"],
        }
    ],
    "stage_adaptations": "At Series A, split backend engineering and DevOps into separate teams.",
}


class SmartMockLLMProvider(MockLLMProvider):
    async def generate_json(self, prompt: str, system_prompt=None, model=None, temperature=0.2):
        if system_prompt and "Organizational Architect" in system_prompt:
            return VALID_ORG_PAYLOAD
        return SAMPLE_VALID_BLUEPRINT


@pytest.fixture(autouse=True)
def setup_mock_org_llm():
    mock = SmartMockLLMProvider()
    set_llm_provider(mock)
    yield mock


# ==============================================================================
# 1. PURE VALIDATOR UNIT TESTS (Hierarchy Consistency, Cycles, Duplicates)
# ==============================================================================

def test_validate_valid_hierarchy():
    """Verify that a valid organizational hierarchy passes without exceptions."""
    org = StructuredOrgHierarchy.model_validate(VALID_ORG_PAYLOAD)
    validate_org_hierarchy(org)  # Should not raise


def test_validate_duplicate_role_ids():
    """Verify detection of duplicate role IDs."""
    data = dict(VALID_ORG_PAYLOAD)
    data["roles"] = list(VALID_ORG_PAYLOAD["roles"]) + [
        dict(VALID_ORG_PAYLOAD["roles"][1])  # Duplicate CTO
    ]
    org = StructuredOrgHierarchy.model_validate(data)
    with pytest.raises(HierarchyValidationError, match="Duplicate role ID detected: 'CTO'"):
        validate_org_hierarchy(org)


def test_validate_multiple_root_positions():
    """Verify detection of multiple root positions (more than one reports_to = None)."""
    data = dict(VALID_ORG_PAYLOAD)
    modified_roles = [dict(r) for r in VALID_ORG_PAYLOAD["roles"]]
    modified_roles[1]["reports_to"] = None  # CTO also made root
    data["roles"] = modified_roles

    org = StructuredOrgHierarchy.model_validate(data)
    with pytest.raises(HierarchyValidationError, match="Multiple root positions detected"):
        validate_org_hierarchy(org)


def test_validate_no_root_position():
    """Verify detection of hierarchies missing a root position."""
    data = dict(VALID_ORG_PAYLOAD)
    modified_roles = [dict(r) for r in VALID_ORG_PAYLOAD["roles"]]
    modified_roles[0]["reports_to"] = "CTO"  # CEO reports to CTO
    data["roles"] = modified_roles

    org = StructuredOrgHierarchy.model_validate(data)
    with pytest.raises(HierarchyValidationError, match="No root position found"):
        validate_org_hierarchy(org)


def test_validate_nonexistent_reporting_target():
    """Verify detection of non-root roles pointing to a ghost manager."""
    data = dict(VALID_ORG_PAYLOAD)
    modified_roles = [dict(r) for r in VALID_ORG_PAYLOAD["roles"]]
    modified_roles[3]["reports_to"] = "NONEXISTENT_MANAGER"
    data["roles"] = modified_roles

    org = StructuredOrgHierarchy.model_validate(data)
    with pytest.raises(HierarchyValidationError, match="reports to non-existent role 'NONEXISTENT_MANAGER'"):
        validate_org_hierarchy(org)


def test_validate_self_reporting():
    """Verify detection of self-reporting roles."""
    data = dict(VALID_ORG_PAYLOAD)
    modified_roles = [dict(r) for r in VALID_ORG_PAYLOAD["roles"]]
    modified_roles[1]["reports_to"] = "CTO"  # CTO reports to CTO
    data["roles"] = modified_roles

    org = StructuredOrgHierarchy.model_validate(data)
    with pytest.raises(HierarchyValidationError, match="cannot report to itself"):
        validate_org_hierarchy(org)


def test_validate_circular_reporting_cycle():
    """Verify detection of circular reporting cycles (A -> B -> C -> A)."""
    data = dict(VALID_ORG_PAYLOAD)
    modified_roles = [dict(r) for r in VALID_ORG_PAYLOAD["roles"]]
    # Create cycle: CTO reports to SENIOR_BACKEND_ENG, while SENIOR_BACKEND_ENG reports to CTO
    modified_roles[1]["reports_to"] = "SENIOR_BACKEND_ENG"
    modified_roles[3]["reports_to"] = "CTO"
    data["roles"] = modified_roles

    org = StructuredOrgHierarchy.model_validate(data)
    with pytest.raises(HierarchyValidationError, match="Circular reporting relationship detected"):
        validate_org_hierarchy(org)


# ==============================================================================
# 2. INTEGRATION TESTS (API, Generation, Editing, Approval, Versioning)
# ==============================================================================


@pytest.mark.asyncio
async def test_generate_organization_success(client: AsyncClient):
    """Verify successful dynamic organization generation from an approved business blueprint."""
    reg = await client.post("/api/v1/auth/register", json={
        "email": "org_founder@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Eleanor Vance",
    })
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # 1. Create Enterprise
    biz_res = await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "Synapse Neural Chips",
        "description": "Ultra low-power neuromorphic processors for edge computing.",
        "stage": "MVP",
        "industry": "Semiconductors / Hardware AI",
    })
    biz_id = biz_res.json()["id"]

    # 2. Create and approve a business blueprint first
    analysis_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/analyses/generate",
        headers=headers,
        json={},
    )
    analysis_id = analysis_res.json()["id"]
    await client.post(f"/api/v1/enterprises/{biz_id}/analyses/{analysis_id}/approve", headers=headers, json={})

    # 3. Generate Organization Hierarchy
    org_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/organizations/generate",
        headers=headers,
        json={},
    )
    assert org_res.status_code == status.HTTP_201_CREATED
    org_data = org_res.json()

    assert org_data["enterprise_id"] == biz_id
    assert org_data["version"] == 1
    assert org_data["status"] == "GENERATED"
    assert len(org_data["org_data"]["roles"]) == 4
    assert len(org_data["org_data"]["departments"]) == 2

    # 4. Fetch React Flow pre-computed graph
    flow_res = await client.get(
        f"/api/v1/enterprises/{biz_id}/organizations/{org_data['id']}/react-flow",
        headers=headers,
    )
    assert flow_res.status_code == status.HTTP_200_OK
    flow_data = flow_res.json()
    assert flow_data["root_role_id"] == "CEO"
    assert len(flow_data["nodes"]) == 4
    assert len(flow_data["edges"]) == 3  # CTO->CEO, GROWTH->CEO, BACKEND->CTO


@pytest.mark.asyncio
async def test_manual_editing_and_approval_workflow(client: AsyncClient, db_session: AsyncSession):
    """Verify manual editing before approval and subsequent approval syncing to database."""
    reg = await client.post("/api/v1/auth/register", json={
        "email": "edit_founder@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Marcus Stone",
    })
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    biz = (await client.post("/api/v1/enterprises", headers=headers, json={
        "name": "RoboFlow Dynamics",
        "description": "Industrial robotic swarm operating system.",
    })).json()
    biz_id = uuid.UUID(biz["id"])

    # Generate blueprint & approve
    ana = (await client.post(f"/api/v1/enterprises/{biz_id}/analyses/generate", headers=headers, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_id}/analyses/{ana['id']}/approve", headers=headers, json={})

    # Generate org
    org = (await client.post(f"/api/v1/enterprises/{biz_id}/organizations/generate", headers=headers, json={})).json()
    org_id = org["id"]

    # 1. Manual edit: Founder adds a new QA engineer reporting to CTO
    modified_org = dict(org["org_data"])
    modified_org["roles"].append({
        "role_id": "LEAD_QA",
        "title": "Lead Quality Assurance & Test Engineer",
        "department_code": "CORE_ENG",
        "level": "OPERATIONAL",
        "reports_to": "CTO",
        "responsibilities": ["Automated end-to-end integration tests"],
        "deliverables": ["Test Harness", "CI Regression Gate"],
        "skills": ["Pytest", "Selenium", "Load Testing"],
        "tools": ["Docker", "GitHub Actions"],
        "kpis": ["Code Coverage > 95%"],
        "is_consolidated": False,
        "explanation": "Founder added dedicated QA testing role.",
    })

    patch_res = await client.patch(
        f"/api/v1/enterprises/{biz_id}/organizations/{org_id}",
        headers=headers,
        json={"org_data": modified_org},
    )
    assert patch_res.status_code == status.HTTP_200_OK
    assert patch_res.json()["status"] == "MODIFIED"
    assert len(patch_res.json()["org_data"]["roles"]) == 5

    # 2. Invalid manual edit attempt (creating circular reporting) fails with 422
    bad_edit = dict(modified_org)
    bad_edit["roles"][1]["reports_to"] = "LEAD_QA"  # CTO reports to QA, QA reports to CTO
    bad_patch = await client.patch(
        f"/api/v1/enterprises/{biz_id}/organizations/{org_id}",
        headers=headers,
        json={"org_data": bad_edit},
    )
    assert bad_patch.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT
    assert "Circular reporting" in bad_patch.json()["detail"]

    # 3. Approve modified org
    approve_res = await client.post(
        f"/api/v1/enterprises/{biz_id}/organizations/{org_id}/approve",
        headers=headers,
        json={"sync_to_departments": True},
    )
    assert approve_res.status_code == status.HTTP_200_OK
    assert approve_res.json()["status"] == "APPROVED"

    # Verify departments and roles were synced to PostgreSQL
    stmt_depts = select(Department).where(Department.enterprise_id == biz_id)
    depts = (await db_session.execute(stmt_depts)).scalars().all()
    dept_codes = [d.code for d in depts]
    assert "CORE_ENG" in dept_codes
    assert "GROWTH" in dept_codes

    stmt_roles = select(DepartmentRole).join(Department).where(Department.enterprise_id == biz_id)
    roles = (await db_session.execute(stmt_roles)).scalars().all()
    role_titles = [r.title for r in roles]
    assert any("Quality Assurance" in t for t in role_titles)
    assert any("Chief Technology Officer" in t for t in role_titles)


@pytest.mark.asyncio
async def test_org_generator_ownership_isolation(client: AsyncClient):
    """Verify that a competitor cannot view, edit, or approve an organization hierarchy belonging to another founder."""
    # Founder A
    reg_a = await client.post("/api/v1/auth/register", json={
        "email": "owner_alpha@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Founder Alpha",
    })
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    biz_a = (await client.post("/api/v1/enterprises", headers=headers_a, json={
        "name": "Secret Enterprise A",
        "description": "Proprietary algorithm pipeline.",
    })).json()
    biz_a_id = biz_a["id"]

    ana_a = (await client.post(f"/api/v1/enterprises/{biz_a_id}/analyses/generate", headers=headers_a, json={})).json()
    await client.post(f"/api/v1/enterprises/{biz_a_id}/analyses/{ana_a['id']}/approve", headers=headers_a, json={})

    org_a = (await client.post(f"/api/v1/enterprises/{biz_a_id}/organizations/generate", headers=headers_a, json={})).json()
    org_a_id = org_a["id"]

    # Founder B (Competitor)
    reg_b = await client.post("/api/v1/auth/register", json={
        "email": "competitor_spy@veos.dev",
        "password": "Password123!Secure",
        "full_name": "Competitor Spy",
    })
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    # Competitor attempts to view Founder A's org -> 403 Forbidden
    hack_get = await client.get(f"/api/v1/enterprises/{biz_a_id}/organizations/{org_a_id}", headers=headers_b)
    assert hack_get.status_code == status.HTTP_403_FORBIDDEN

    # Competitor attempts to edit Founder A's org -> 403 Forbidden
    hack_edit = await client.patch(
        f"/api/v1/enterprises/{biz_a_id}/organizations/{org_a_id}",
        headers=headers_b,
        json={"org_data": VALID_ORG_PAYLOAD},
    )
    assert hack_edit.status_code == status.HTTP_403_FORBIDDEN

    # Competitor attempts to approve Founder A's org -> 403 Forbidden
    hack_approve = await client.post(
        f"/api/v1/enterprises/{biz_a_id}/organizations/{org_a_id}/approve",
        headers=headers_b,
        json={},
    )
    assert hack_approve.status_code == status.HTTP_403_FORBIDDEN
