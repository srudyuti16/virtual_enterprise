import uuid
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.schemas import (
    AgentDetailResponse,
    AgentScopedPermissions,
    AgentSummaryResponse,
    AgentSupervisorBrief,
    AgentToolAccess,
)
from app.models import Agent, AgentStatusEnum, Department, DepartmentRole


class AgentRegistry:
    """Registry and lookup service for enterprise AI agents, reporting relationships, and metrics."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_agent(self, enterprise_id: uuid.UUID, agent_id: uuid.UUID) -> Agent:
        """Fetch a single agent by ID with verified enterprise ownership isolation."""
        stmt = (
            select(Agent)
            .where(
                Agent.id == agent_id,
                Agent.enterprise_id == enterprise_id,
            )
            .options(
                selectinload(Agent.department),
                selectinload(Agent.role),
                selectinload(Agent.supervisor).selectinload(Agent.role),
                selectinload(Agent.subordinates).selectinload(Agent.role),
            )
        )
        agent = (await self.db.execute(stmt)).scalar_one_or_none()
        if not agent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Agent not found in this enterprise.",
            )
        return agent

    async def list_agents(
        self,
        enterprise_id: uuid.UUID,
        department_id: Optional[uuid.UUID] = None,
        agent_status: Optional[str] = None,
        role_level: Optional[str] = None,
        search: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> List[AgentSummaryResponse]:
        """Query enterprise agents with multi-criteria filtering."""
        stmt = (
            select(Agent)
            .join(Department, Agent.department_id == Department.id)
            .join(DepartmentRole, Agent.role_id == DepartmentRole.id)
            .where(Agent.enterprise_id == enterprise_id)
            .options(
                selectinload(Agent.department),
                selectinload(Agent.role),
                selectinload(Agent.supervisor),
            )
            .order_by(Agent.created_at.asc())
        )

        if department_id:
            stmt = stmt.where(Agent.department_id == department_id)
        if agent_status:
            stmt = stmt.where(Agent.status == agent_status.upper())
        if role_level:
            stmt = stmt.where(DepartmentRole.level == role_level.upper())
        if search:
            pattern = f"%{search.strip().lower()}%"
            stmt = stmt.where(
                or_(
                    Agent.name.ilike(pattern),
                    Agent.callsign.ilike(pattern),
                    DepartmentRole.title.ilike(pattern),
                )
            )

        stmt = stmt.offset(offset).limit(limit)
        agents = (await self.db.execute(stmt)).scalars().all()

        summaries: List[AgentSummaryResponse] = []
        for a in agents:
            summaries.append(
                AgentSummaryResponse(
                    id=a.id,
                    enterprise_id=a.enterprise_id,
                    department_id=a.department_id,
                    department_code=a.department.code if a.department else "GEN",
                    department_name=a.department.name if a.department else "General",
                    role_id=a.role_id,
                    role_title=a.role.title if a.role else a.callsign,
                    role_level=a.role.level if a.role else "OPERATIONAL",
                    supervisor_agent_id=a.supervisor_agent_id,
                    supervisor_name=a.supervisor.name if a.supervisor else None,
                    name=a.name,
                    callsign=a.callsign,
                    avatar_url=a.avatar_url,
                    status=a.status,
                    model_name=a.model_name,
                    is_active=a.is_active,
                    created_at=a.created_at,
                    updated_at=a.updated_at,
                )
            )

        return summaries

    async def get_agent_detail(
        self,
        enterprise_id: uuid.UUID,
        agent_id: uuid.UUID,
    ) -> AgentDetailResponse:
        """Fetch complete agent detail with resolved supervisor and direct subordinate briefs."""
        agent = await self.get_agent(enterprise_id, agent_id)

        # Build supervisor brief
        supervisor_brief: Optional[AgentSupervisorBrief] = None
        if agent.supervisor:
            supervisor_brief = AgentSupervisorBrief(
                id=agent.supervisor.id,
                name=agent.supervisor.name,
                callsign=agent.supervisor.callsign,
                role_title=agent.supervisor.role.title if agent.supervisor.role else agent.supervisor.callsign,
                status=agent.supervisor.status,
            )

        # Build subordinates brief list
        subordinates_brief: List[AgentSupervisorBrief] = []
        for sub in agent.subordinates:
            subordinates_brief.append(
                AgentSupervisorBrief(
                    id=sub.id,
                    name=sub.name,
                    callsign=sub.callsign,
                    role_title=sub.role.title if sub.role else sub.callsign,
                    status=sub.status,
                )
            )

        # Extract tool access and scoped permissions
        tool_acc = AgentToolAccess.model_validate(agent.tool_access or {})
        scoped_perms = AgentScopedPermissions.model_validate(agent.scoped_permissions or {})

        return AgentDetailResponse(
            id=agent.id,
            enterprise_id=agent.enterprise_id,
            department_id=agent.department_id,
            department_code=agent.department.code if agent.department else "GEN",
            department_name=agent.department.name if agent.department else "General",
            role_id=agent.role_id,
            role_title=agent.role.title if agent.role else agent.callsign,
            role_level=agent.role.level if agent.role else "OPERATIONAL",
            supervisor_agent_id=agent.supervisor_agent_id,
            supervisor=supervisor_brief,
            subordinates=subordinates_brief,
            name=agent.name,
            callsign=agent.callsign,
            avatar_url=agent.avatar_url,
            system_prompt=agent.system_prompt,
            status=agent.status,
            llm_provider=agent.llm_provider,
            model_name=agent.model_name,
            temperature=float(agent.temperature),
            max_tokens=agent.max_tokens,
            capabilities=agent.capabilities or [],
            memory_reference=agent.memory_reference,
            tool_access=tool_acc,
            scoped_permissions=scoped_perms,
            kpis=agent.kpis or [],
            lifecycle_history=agent.lifecycle_history or [],
            total_tokens_consumed=agent.total_tokens_consumed,
            total_cost_accrued=float(agent.total_cost_accrued),
            current_task_id=agent.current_task_id,
            is_active=agent.is_active,
            created_at=agent.created_at,
            updated_at=agent.updated_at,
        )

    async def get_supervisor_chain(
        self,
        enterprise_id: uuid.UUID,
        agent_id: uuid.UUID,
    ) -> List[AgentSupervisorBrief]:
        """Traverse upwards to retrieve the complete escalation and reporting chain to CEO."""
        chain: List[AgentSupervisorBrief] = []
        current = await self.get_agent(enterprise_id, agent_id)
        visited = {current.id}

        while current.supervisor_agent_id:
            if current.supervisor_agent_id in visited:
                break  # Cycle safeguard
            visited.add(current.supervisor_agent_id)
            supervisor = await self.get_agent(enterprise_id, current.supervisor_agent_id)
            chain.append(
                AgentSupervisorBrief(
                    id=supervisor.id,
                    name=supervisor.name,
                    callsign=supervisor.callsign,
                    role_title=supervisor.role.title if supervisor.role else supervisor.callsign,
                    status=supervisor.status,
                )
            )
            current = supervisor

        return chain
