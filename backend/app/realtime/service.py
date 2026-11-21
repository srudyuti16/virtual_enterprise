import logging
import uuid
from typing import Any, Dict, List, Optional
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ActorTypeEnum, EnterpriseEvent
from app.realtime.connection_manager import connection_manager
from app.realtime.schemas import ServerMessageType

logger = logging.getLogger(__name__)


class EventDispatcher:
    """Dispatches business-scoped events, ensuring database persistence before broadcast."""

    @classmethod
    async def publish_event(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
        event_type: str,
        entity_type: str,
        entity_id: Optional[uuid.UUID],
        actor_type: ActorTypeEnum,
        actor_id: Optional[uuid.UUID],
        payload: Dict[str, Any],
        correlation_id: Optional[str] = None,
        commit: bool = True,
    ) -> EnterpriseEvent:
        """Persist a critical enterprise event with a monotonic sequence number and broadcast via WebSockets.

        Guarantees:
        1. Monotonically increasing sequence numbers per enterprise.
        2. Database persistence occurs BEFORE any broadcast is made.
        3. Real-time broadcast to active subscribers on success.
        """
        # 1. Compute next monotonic sequence number for this enterprise
        seq_stmt = select(func.coalesce(func.max(EnterpriseEvent.sequence_number), 0)).where(
            EnterpriseEvent.enterprise_id == enterprise_id
        )
        current_max = (await db.execute(seq_stmt)).scalar() or 0
        next_seq = current_max + 1

        # 2. Persist event entity
        event = EnterpriseEvent(
            id=uuid.uuid4(),
            enterprise_id=enterprise_id,
            sequence_number=next_seq,
            event_type=event_type,
            entity_type=entity_type,
            entity_id=entity_id,
            actor_type=actor_type,
            actor_id=actor_id,
            payload=payload or {},
            correlation_id=correlation_id,
        )
        db.add(event)
        await db.flush()

        if commit:
            await db.commit()
            await db.refresh(event)

        # 3. Format serialized event payload
        event_dict = {
            "id": str(event.id),
            "enterprise_id": str(event.enterprise_id),
            "sequence_number": event.sequence_number,
            "event_type": event.event_type,
            "entity_type": event.entity_type,
            "entity_id": str(event.entity_id) if event.entity_id else None,
            "actor_type": str(event.actor_type.value if hasattr(event.actor_type, "value") else event.actor_type),
            "actor_id": str(event.actor_id) if event.actor_id else None,
            "payload": event.payload,
            "correlation_id": event.correlation_id,
            "created_at": event.created_at.isoformat() if event.created_at else None,
        }

        # 4. Broadcast to active WebSocket connections
        message = {
            "type": ServerMessageType.EVENT.value,
            "event": event_dict,
        }
        await connection_manager.broadcast(enterprise_id, message)
        logger.debug(f"Published event {event.id} seq={event.sequence_number} type={event.event_type} enterprise={enterprise_id}")

        return event

    @classmethod
    async def get_events_since(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
        since_sequence: int = 0,
        limit: int = 100,
    ) -> List[EnterpriseEvent]:
        """Fetch historical events after a specific sequence number for reconnection reconciliation."""
        stmt = (
            select(EnterpriseEvent)
            .where(
                EnterpriseEvent.enterprise_id == enterprise_id,
                EnterpriseEvent.sequence_number > since_sequence,
            )
            .order_by(EnterpriseEvent.sequence_number.asc())
            .limit(limit)
        )
        return (await db.execute(stmt)).scalars().all()

    @classmethod
    async def get_latest_sequence_number(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
    ) -> int:
        """Get the current latest sequence number for an enterprise."""
        stmt = select(func.coalesce(func.max(EnterpriseEvent.sequence_number), 0)).where(
            EnterpriseEvent.enterprise_id == enterprise_id
        )
        return (await db.execute(stmt)).scalar() or 0
