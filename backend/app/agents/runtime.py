import uuid
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.schemas import AgentRuntimeConfig
from app.memory.service import MemoryService
from app.models import Agent, AgentStatusEnum, MemoryAccessLevelEnum


class SharedAgentRuntime:
    """Shared execution runtime engine for Virtual Enterprise OS.
    
    Architectural invariant:
    VEOS does NOT create individual OS processes or docker containers per agent.
    Instead, this shared runtime dynamically loads the persistent agent configuration,
    memory reference, tool access whitelist, and scoped permissions on-demand when
    a task or message arrives.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def load_execution_context(
        self,
        enterprise_id: uuid.UUID,
        agent_id: uuid.UUID,
    ) -> AgentRuntimeConfig:
        """Dynamically load the complete execution context for an agent when a task triggers."""
        stmt = (
            select(Agent)
            .where(
                Agent.id == agent_id,
                Agent.enterprise_id == enterprise_id,
            )
            .options(
                selectinload(Agent.department),
                selectinload(Agent.role),
            )
        )
        agent = (await self.db.execute(stmt)).scalar_one_or_none()
        if not agent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Agent not found.",
            )

        # Operational availability check
        if agent.status == AgentStatusEnum.TERMINATED:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Agent '{agent.name}' ({agent.callsign}) is TERMINATED and cannot execute tasks.",
            )
        if agent.status == AgentStatusEnum.PAUSED:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Agent '{agent.name}' ({agent.callsign}) is PAUSED. Resume agent prior to execution.",
            )

        tool_acc = agent.tool_access or {}
        scoped_perms = agent.scoped_permissions or {}

        return AgentRuntimeConfig(
            agent_id=agent.id,
            enterprise_id=agent.enterprise_id,
            name=agent.name,
            callsign=agent.callsign,
            role_title=agent.role.title if agent.role else agent.callsign,
            department_code=agent.department.code if agent.department else "GEN",
            system_prompt=agent.system_prompt,
            memory_reference=agent.memory_reference,
            llm_provider=agent.llm_provider,
            model_name=agent.model_name,
            temperature=float(agent.temperature),
            max_tokens=agent.max_tokens,
            allowed_tools=tool_acc.get("allowed_tools", []),
            denied_tools=tool_acc.get("denied_tools", []),
            approval_threshold_usd=float(scoped_perms.get("approval_threshold_usd", 50.0)),
            max_daily_budget_usd=float(scoped_perms.get("max_daily_budget_usd", 100.0)),
            can_delegate_tasks=bool(scoped_perms.get("can_delegate_tasks", True)),
            requires_founder_approval=bool(scoped_perms.get("requires_founder_approval", False)),
        )

    def is_tool_authorized(self, config: AgentRuntimeConfig, tool_name: str) -> bool:
        """Check if an agent is authorized to execute a specific tool in its sandbox."""
        clean_name = tool_name.strip().lower()
        # Strict denied precedence
        if any(d.lower() == clean_name for d in config.denied_tools):
            return False
        # Whitelist check
        return any(a.lower() == clean_name for a in config.allowed_tools)

    def check_spending_permitted(
        self,
        config: AgentRuntimeConfig,
        amount_usd: float,
    ) -> Dict[str, Any]:
        """Verify whether an action requiring expenditure is within the agent's autonomous threshold."""
        if config.requires_founder_approval:
            return {
                "permitted": False,
                "requires_approval": True,
                "reason": "Agent configuration requires founder approval for all spending.",
            }
        if amount_usd > config.approval_threshold_usd:
            return {
                "permitted": False,
                "requires_approval": True,
                "reason": f"Expenditure ${amount_usd:.2f} exceeds agent autonomous threshold ${config.approval_threshold_usd:.2f}.",
            }
        return {
            "permitted": True,
            "requires_approval": False,
            "reason": "Within autonomous operational budget.",
        }

    async def retrieve_agent_context_memories(
        self,
        enterprise_id: uuid.UUID,
        agent_id: uuid.UUID,
        query: Optional[str] = None,
        tags: Optional[List[str]] = None,
        limit: int = 5,
    ) -> List[Dict[str, Any]]:
        """Retrieve contextual memories relevant to the agent's identity, role, and current prompt."""
        stmt = select(Agent).where(Agent.id == agent_id, Agent.enterprise_id == enterprise_id).options(selectinload(Agent.role))
        agent = (await self.db.execute(stmt)).scalar_one_or_none()
        if not agent:
            return []

        role_level = agent.role.level if agent.role else "OPERATIONAL"
        return await MemoryService.retrieve_contextual_memories(
            db=self.db,
            enterprise_id=enterprise_id,
            query=query,
            tags=tags,
            agent_id=agent_id,
            access_level=role_level,
            limit=limit,
        )
