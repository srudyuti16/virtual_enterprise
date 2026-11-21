import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ActorTypeEnum, Agent, AgentStatusEnum
from app.realtime.service import EventDispatcher


class AgentLifecycleManager:
    """Controls and validates lifecycle state machine transitions for AI agents,
    maintaining an immutable audit log of operational state changes.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def transition_lifecycle(
        self,
        enterprise_id: uuid.UUID,
        agent_id: uuid.UUID,
        action: str,
        reason: Optional[str] = None,
        actor_id: Optional[uuid.UUID] = None,
    ) -> Agent:
        """Execute a state machine transition with strict invariant validation."""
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

        current_status = agent.status
        action_clean = action.strip().lower()
        new_status: AgentStatusEnum

        if action_clean == "activate":
            if current_status == AgentStatusEnum.TERMINATED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot directly activate a terminated agent. Use 'recommission' instead.",
                )
            if current_status == AgentStatusEnum.IDLE:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Agent is already active and idle.",
                )
            new_status = AgentStatusEnum.IDLE
            agent.is_active = True

        elif action_clean == "pause":
            if current_status == AgentStatusEnum.TERMINATED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot pause a terminated agent.",
                )
            if current_status == AgentStatusEnum.PAUSED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Agent is already paused.",
                )
            new_status = AgentStatusEnum.PAUSED

        elif action_clean == "resume":
            if current_status != AgentStatusEnum.PAUSED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot resume agent from status '{current_status.value}'. Agent must be in PAUSED state.",
                )
            new_status = AgentStatusEnum.IDLE

        elif action_clean == "terminate":
            if current_status == AgentStatusEnum.TERMINATED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Agent is already terminated.",
                )
            new_status = AgentStatusEnum.TERMINATED
            agent.is_active = False

        elif action_clean == "reset":
            if current_status != AgentStatusEnum.FAILED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot reset agent from '{current_status.value}'. Reset is only applicable to FAILED agents.",
                )
            new_status = AgentStatusEnum.IDLE

        elif action_clean == "recommission":
            if current_status != AgentStatusEnum.TERMINATED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Recommission is only applicable to TERMINATED agents. Current status: '{current_status.value}'.",
                )
            new_status = AgentStatusEnum.IDLE
            agent.is_active = True

        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown lifecycle action '{action}'. Supported actions: 'activate', 'pause', 'resume', 'terminate', 'reset', 'recommission'.",
            )

        # Record audit log in lifecycle_history
        history = list(agent.lifecycle_history or [])
        history.append({
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "from_status": current_status.value,
            "to_status": new_status.value,
            "action": action_clean.upper(),
            "reason": reason or f"Founder executed lifecycle action '{action_clean}'.",
            "actor_id": str(actor_id) if actor_id else "FOUNDER_CEO",
        })

        agent.status = new_status
        agent.lifecycle_history = history
        agent.updated_at = datetime.now(timezone.utc)

        self.db.add(agent)
        await self.db.commit()
        await self.db.refresh(agent)

        # Broadcast real-time agent status change
        await EventDispatcher.publish_event(
            db=self.db,
            enterprise_id=enterprise_id,
            event_type="AGENT_STATUS_CHANGED",
            entity_type="AGENT",
            entity_id=agent.id,
            actor_type=ActorTypeEnum.CEO if actor_id else ActorTypeEnum.SYSTEM,
            actor_id=actor_id,
            payload={
                "agent_id": str(agent.id),
                "name": agent.name,
                "callsign": agent.callsign,
                "old_status": current_status.value,
                "new_status": new_status.value,
                "action": action_clean.upper(),
                "reason": reason,
                "department_id": str(agent.department_id) if agent.department_id else None,
            },
        )

        return agent
