import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AgentCheckpoint
from app.orchestration.state import OrchestrationState


class EnterpriseCheckpointSaver:
    """Persistent database checkpointer for VEOS LangGraph workflows.
    
    Persists intermediate execution states into the PostgreSQL agent_checkpoints
    table, supporting crash recovery, human-in-the-loop pauses, and resumption.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def save_checkpoint(
        self,
        task_id: uuid.UUID,
        agent_id: uuid.UUID,
        thread_id: str,
        node_name: str,
        state: OrchestrationState,
        parent_checkpoint_id: Optional[str] = None,
    ) -> str:
        checkpoint_id = f"chk_{uuid.uuid4().hex[:12]}_{int(datetime.now(timezone.utc).timestamp())}"

        # Clean serializable copy of state blob
        state_blob = dict(state)

        record = AgentCheckpoint(
            id=uuid.uuid4(),
            agent_id=agent_id,
            task_id=task_id,
            thread_id=thread_id,
            checkpoint_id=checkpoint_id,
            parent_checkpoint_id=parent_checkpoint_id,
            node_name=node_name,
            state_blob=state_blob,
            metadata_info={
                "iteration": state.get("iteration", 1),
                "status": state.get("status", "IN_PROGRESS"),
                "review_verdict": state.get("review_verdict"),
            },
        )
        self.db.add(record)
        await self.db.flush()
        return checkpoint_id

    async def get_latest_checkpoint(
        self,
        thread_id: str,
    ) -> Optional[Dict[str, Any]]:
        stmt = (
            select(AgentCheckpoint)
            .where(AgentCheckpoint.thread_id == thread_id)
            .order_by(AgentCheckpoint.created_at.desc())
        )
        chk = (await self.db.execute(stmt)).scalars().first()
        if not chk:
            return None

        return {
            "checkpoint_id": chk.checkpoint_id,
            "node_name": chk.node_name,
            "state_blob": chk.state_blob,
            "created_at": chk.created_at.isoformat() if chk.created_at else None,
        }

    async def get_latest_task_checkpoint(
        self,
        task_id: uuid.UUID,
    ) -> Optional[Dict[str, Any]]:
        stmt = (
            select(AgentCheckpoint)
            .where(AgentCheckpoint.task_id == task_id)
            .order_by(AgentCheckpoint.created_at.desc())
        )
        chk = (await self.db.execute(stmt)).scalars().first()
        if not chk:
            return None

        return {
            "checkpoint_id": chk.checkpoint_id,
            "node_name": chk.node_name,
            "state_blob": chk.state_blob,
            "created_at": chk.created_at.isoformat() if chk.created_at else None,
        }
