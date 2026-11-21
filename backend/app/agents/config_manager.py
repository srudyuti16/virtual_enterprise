import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.schemas import AgentUpdateRequest
from app.models import Agent


class AgentConfigurationManager:
    """Manages validation and dynamic updates for persistent agent configurations, tools, and permissions."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def update_agent_configuration(
        self,
        enterprise_id: uuid.UUID,
        agent_id: uuid.UUID,
        payload: AgentUpdateRequest,
    ) -> Agent:
        """Apply validated configuration updates to an agent instance."""
        stmt = select(Agent).where(
            Agent.id == agent_id,
            Agent.enterprise_id == enterprise_id,
        )
        agent = (await self.db.execute(stmt)).scalar_one_or_none()
        if not agent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Agent not found.",
            )

        # 1. Update basic identity
        if payload.name is not None:
            agent.name = payload.name.strip()
        if payload.avatar_url is not None:
            agent.avatar_url = payload.avatar_url.strip()

        # 2. Update callsign with uniqueness check
        if payload.callsign is not None:
            clean_callsign = payload.callsign.strip().upper()
            if clean_callsign != agent.callsign:
                stmt_dup = select(Agent).where(
                    Agent.enterprise_id == enterprise_id,
                    Agent.callsign == clean_callsign,
                    Agent.id != agent_id,
                )
                if (await self.db.execute(stmt_dup)).scalar_one_or_none():
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"Callsign '{clean_callsign}' is already in use by another agent in this enterprise.",
                    )
                agent.callsign = clean_callsign

        # 3. Update system prompt / instructions
        if payload.system_prompt is not None:
            agent.system_prompt = payload.system_prompt.strip()

        # 4. Update capabilities & KPIs
        if payload.capabilities is not None:
            agent.capabilities = payload.capabilities
        if payload.kpis is not None:
            agent.kpis = payload.kpis

        # 5. Update supervisor relationship with cycle prevention
        if payload.supervisor_agent_id is not None:
            if payload.supervisor_agent_id == agent.id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="An agent cannot report to itself.",
                )
            # Cycle detection
            visited = {agent.id}
            curr_id = payload.supervisor_agent_id
            while curr_id:
                if curr_id in visited:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Invalid supervisor assignment: Circular reporting relationship detected.",
                    )
                visited.add(curr_id)
                stmt_curr = select(Agent).where(
                    Agent.id == curr_id,
                    Agent.enterprise_id == enterprise_id,
                )
                curr_agent = (await self.db.execute(stmt_curr)).scalar_one_or_none()
                if not curr_agent:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Supervisor agent {curr_id} does not exist.",
                    )
                curr_id = curr_agent.supervisor_agent_id

            agent.supervisor_agent_id = payload.supervisor_agent_id

        # 6. Update LLM configuration
        if payload.llm_config is not None:
            cfg = payload.llm_config
            agent.llm_provider = cfg.provider
            agent.model_name = cfg.model_name
            agent.temperature = cfg.temperature
            agent.max_tokens = cfg.max_tokens

        # 7. Update tool access
        if payload.tool_access is not None:
            tool_data = payload.tool_access.model_dump()
            # Enforce that denied tools override allowed tools
            denied_set = set(tool_data.get("denied_tools", []))
            cleaned_allowed = [t for t in tool_data.get("allowed_tools", []) if t not in denied_set]
            agent.tool_access = {
                "allowed_tools": cleaned_allowed,
                "denied_tools": list(denied_set),
            }

        # 8. Update scoped permissions
        if payload.scoped_permissions is not None:
            agent.scoped_permissions = payload.scoped_permissions.model_dump()

        agent.updated_at = datetime.now(timezone.utc)
        self.db.add(agent)
        await self.db.commit()
        await self.db.refresh(agent)
        return agent
