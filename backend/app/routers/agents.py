import uuid
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.config_manager import AgentConfigurationManager
from app.agents.factory import AgentFactory
from app.agents.lifecycle import AgentLifecycleManager
from app.agents.registry import AgentRegistry
from app.agents.runtime import SharedAgentRuntime
from app.agents.schemas import (
    AgentCreateRequest,
    AgentDetailResponse,
    AgentLifecycleTransitionRequest,
    AgentProvisionRequest,
    AgentRuntimeConfig,
    AgentSummaryResponse,
    AgentSupervisorBrief,
    AgentUpdateRequest,
)
from app.auth import get_current_user
from app.database import get_db
from app.models import Enterprise, User

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}/agents",
    tags=["AI Employees & Agents"],
)


async def _verify_enterprise_ownership(
    db: AsyncSession,
    enterprise_id: uuid.UUID,
    user_id: uuid.UUID,
) -> Enterprise:
    """Verify enterprise exists and is owned by the authenticated founder."""
    stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
    enterprise = (await db.execute(stmt)).scalar_one_or_none()
    if not enterprise:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Enterprise not found.",
        )
    if enterprise.owner_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not have permission to manage agents in this enterprise.",
        )
    return enterprise


@router.post("/provision", response_model=List[AgentSummaryResponse], status_code=status.HTTP_201_CREATED)
async def provision_enterprise_agents(
    enterprise_id: uuid.UUID,
    payload: AgentProvisionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[AgentSummaryResponse]:
    """Batch-convert approved organizational hierarchy positions into persistent AI agent instances."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    factory = AgentFactory(db)
    await factory.provision_enterprise_agents(
        enterprise_id=enterprise_id,
        org_hierarchy_id=payload.org_hierarchy_id,
        default_model=payload.default_model,
        default_provider=payload.default_provider or "ollama",
    )
    registry = AgentRegistry(db)
    return await registry.list_agents(enterprise_id=enterprise_id)


@router.post("", response_model=AgentDetailResponse, status_code=status.HTTP_201_CREATED)
async def create_single_agent(
    enterprise_id: uuid.UUID,
    payload: AgentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentDetailResponse:
    """Manually hire / create an individual persistent AI agent instance."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    factory = AgentFactory(db)
    agent = await factory.create_single_agent(enterprise_id=enterprise_id, payload=payload)
    registry = AgentRegistry(db)
    return await registry.get_agent_detail(enterprise_id=enterprise_id, agent_id=agent.id)


@router.get("", response_model=List[AgentSummaryResponse])
async def list_agents(
    enterprise_id: uuid.UUID,
    department_id: Optional[uuid.UUID] = Query(None, description="Filter by department UUID"),
    status: Optional[str] = Query(None, description="Filter by status (IDLE, PAUSED, TERMINATED, etc.)"),
    level: Optional[str] = Query(None, description="Filter by role level (EXECUTIVE, MANAGERIAL, OPERATIONAL)"),
    search: Optional[str] = Query(None, description="Search by name, callsign, or title"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[AgentSummaryResponse]:
    """Retrieve all AI employees in this enterprise with optional filtering."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    registry = AgentRegistry(db)
    return await registry.list_agents(
        enterprise_id=enterprise_id,
        department_id=department_id,
        agent_status=status,
        role_level=level,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/{agent_id}", response_model=AgentDetailResponse)
async def get_agent_profile(
    enterprise_id: uuid.UUID,
    agent_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentDetailResponse:
    """Retrieve detailed profile of an AI Employee, including supervisor, subordinates, tools, and permissions."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    registry = AgentRegistry(db)
    return await registry.get_agent_detail(enterprise_id=enterprise_id, agent_id=agent_id)


@router.patch("/{agent_id}", response_model=AgentDetailResponse)
async def update_agent(
    enterprise_id: uuid.UUID,
    agent_id: uuid.UUID,
    payload: AgentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentDetailResponse:
    """Update agent configuration, instructions, supervisor, tool access, or scoped permissions."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    cfg_mgr = AgentConfigurationManager(db)
    await cfg_mgr.update_agent_configuration(enterprise_id=enterprise_id, agent_id=agent_id, payload=payload)
    registry = AgentRegistry(db)
    return await registry.get_agent_detail(enterprise_id=enterprise_id, agent_id=agent_id)


@router.post("/{agent_id}/lifecycle", response_model=AgentDetailResponse)
async def transition_agent_lifecycle(
    enterprise_id: uuid.UUID,
    agent_id: uuid.UUID,
    payload: AgentLifecycleTransitionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentDetailResponse:
    """Execute a validated lifecycle state transition (activate, pause, resume, terminate, reset, recommission)."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    lifecycle_mgr = AgentLifecycleManager(db)
    await lifecycle_mgr.transition_lifecycle(
        enterprise_id=enterprise_id,
        agent_id=agent_id,
        action=payload.action,
        reason=payload.reason,
        actor_id=current_user.id,
    )
    registry = AgentRegistry(db)
    return await registry.get_agent_detail(enterprise_id=enterprise_id, agent_id=agent_id)


@router.get("/{agent_id}/runtime-config", response_model=AgentRuntimeConfig)
async def get_agent_runtime_config(
    enterprise_id: uuid.UUID,
    agent_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentRuntimeConfig:
    """Fetch the runtime configuration loaded on-demand by the shared execution runtime."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    runtime = SharedAgentRuntime(db)
    return await runtime.load_execution_context(enterprise_id=enterprise_id, agent_id=agent_id)


@router.get("/{agent_id}/supervisors", response_model=List[AgentSupervisorBrief])
async def get_supervisor_chain(
    enterprise_id: uuid.UUID,
    agent_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[AgentSupervisorBrief]:
    """Fetch the hierarchical chain of supervisors up to the root executive."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    registry = AgentRegistry(db)
    return await registry.get_supervisor_chain(enterprise_id=enterprise_id, agent_id=agent_id)
