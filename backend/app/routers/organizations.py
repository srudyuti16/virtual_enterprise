import uuid
from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.organization.schemas import (
    OrgApproveRequest,
    OrgGenerateRequest,
    OrgUpdateRequest,
    OrganizationResponse,
    ReactFlowOrgGraph,
)
from app.organization.service import OrganizationService

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}/organizations",
    tags=["Dynamic Organization Generator"],
)


@router.post("/generate", response_model=OrganizationResponse, status_code=status.HTTP_201_CREATED)
async def generate_organization_hierarchy(
    enterprise_id: uuid.UUID,
    payload: OrgGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrganizationResponse:
    """Dynamically generate a structured organizational hierarchy from an approved business blueprint."""
    service = OrganizationService(db)
    org = await service.generate_organization(enterprise_id, current_user, payload)
    return OrganizationResponse.model_validate(org)


@router.get("", response_model=List[OrganizationResponse])
async def list_organization_hierarchies(
    enterprise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[OrganizationResponse]:
    """List all generated organization hierarchy versions for this enterprise."""
    service = OrganizationService(db)
    orgs = await service.list_organizations(enterprise_id, current_user.id)
    return [OrganizationResponse.model_validate(o) for o in orgs]


@router.get("/{org_id}", response_model=OrganizationResponse)
async def get_organization_hierarchy(
    enterprise_id: uuid.UUID,
    org_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrganizationResponse:
    """Retrieve details of a specific organization hierarchy version."""
    service = OrganizationService(db)
    org = await service.get_organization(enterprise_id, org_id, current_user.id)
    return OrganizationResponse.model_validate(org)


@router.patch("/{org_id}", response_model=OrganizationResponse)
async def update_organization_hierarchy(
    enterprise_id: uuid.UUID,
    org_id: uuid.UUID,
    payload: OrgUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrganizationResponse:
    """Allow manual founder modifications to roles, departments, or reporting trees before approval.
    Re-validates hierarchy consistency, non-cyclicity, and reporting validity.
    """
    service = OrganizationService(db)
    updated = await service.update_organization(enterprise_id, org_id, current_user.id, payload.org_data)
    return OrganizationResponse.model_validate(updated)


@router.post("/{org_id}/approve", response_model=OrganizationResponse)
async def approve_organization_hierarchy(
    enterprise_id: uuid.UUID,
    org_id: uuid.UUID,
    payload: OrgApproveRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrganizationResponse:
    """Founder officially approves an organizational hierarchy, superseding older versions
    and optionally syncing dynamic departments and roles into the relational database.
    """
    service = OrganizationService(db)
    approved = await service.approve_organization(
        enterprise_id,
        org_id,
        current_user.id,
        sync_to_departments=payload.sync_to_departments,
    )
    return OrganizationResponse.model_validate(approved)


@router.get("/{org_id}/react-flow", response_model=ReactFlowOrgGraph)
async def get_react_flow_org_graph(
    enterprise_id: uuid.UUID,
    org_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ReactFlowOrgGraph:
    """Generate pre-calculated React Flow hierarchical coordinates and animated edges for visualization."""
    service = OrganizationService(db)
    graph = await service.build_react_flow_graph(enterprise_id, org_id, current_user.id)
    return graph
