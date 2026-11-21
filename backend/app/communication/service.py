from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy import and_, desc, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    ActorTypeEnum,
    Agent,
    AgentMessage,
    Department,
    Enterprise,
    MessageScopeEnum,
    Task,
    User,
)
from app.communication.schemas import (
    MarkMessagesReadRequest,
    MessageCreateRequest,
    MessageResponse,
    MessageThreadResponse,
)
from app.realtime.service import EventDispatcher


class CommunicationService:
    @classmethod
    async def _resolve_actor_names(
        cls,
        db: AsyncSession,
        messages: List[AgentMessage],
    ) -> List[Dict[str, Any]]:
        """Attach sender_name and recipient_name to messages."""
        if not messages:
            return []

        agent_ids = set()
        user_ids = set()

        for m in messages:
            if m.sender_type == ActorTypeEnum.AGENT:
                agent_ids.add(m.sender_id)
            elif m.sender_type == ActorTypeEnum.CEO:
                user_ids.add(m.sender_id)

            if m.recipient_id:
                if m.recipient_type == ActorTypeEnum.AGENT:
                    agent_ids.add(m.recipient_id)
                elif m.recipient_type == ActorTypeEnum.CEO:
                    user_ids.add(m.recipient_id)

        name_map: Dict[str, str] = {}

        if agent_ids:
            agent_res = await db.execute(select(Agent.id, Agent.name, Agent.callsign).where(Agent.id.in_(agent_ids)))
            for row in agent_res:
                name_map[f"agent_{row[0]}"] = f"{row[1]} ({row[2]})"

        if user_ids:
            user_res = await db.execute(select(User.id, User.full_name, User.email).where(User.id.in_(user_ids)))
            for row in user_res:
                name_map[f"user_{row[0]}"] = row[1] or row[2]

        results = []
        for m in messages:
            sender_key = f"agent_{m.sender_id}" if m.sender_type == ActorTypeEnum.AGENT else f"user_{m.sender_id}"
            recipient_key = (
                f"agent_{m.recipient_id}"
                if m.recipient_type == ActorTypeEnum.AGENT
                else f"user_{m.recipient_id}"
                if m.recipient_id
                else None
            )

            sender_name = name_map.get(sender_key, "System" if m.sender_type == ActorTypeEnum.SYSTEM else "Unknown")
            recipient_name = name_map.get(recipient_key) if recipient_key else None

            results.append({
                "id": m.id,
                "enterprise_id": m.enterprise_id,
                "task_id": m.task_id,
                "department_id": m.department_id,
                "scope": m.scope,
                "sender_type": m.sender_type,
                "sender_id": m.sender_id,
                "sender_name": sender_name,
                "recipient_type": m.recipient_type,
                "recipient_id": m.recipient_id,
                "recipient_name": recipient_name,
                "content": m.content,
                "structured_data": m.structured_data or {},
                "is_read": m.is_read,
                "read_at": m.read_at,
                "parent_message_id": m.parent_message_id,
                "created_at": m.created_at,
            })

        return results

    @classmethod
    async def send_message(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        sender_type: ActorTypeEnum,
        sender_id: UUID,
        req: MessageCreateRequest,
    ) -> MessageResponse:
        """Send a message across founder, agent, department channel, or task thread with enterprise isolation."""
        # Validate recipient or target entities belong to enterprise
        if req.department_id:
            dept_res = await db.execute(
                select(Department.id).where(
                    and_(Department.id == req.department_id, Department.enterprise_id == enterprise_id)
                )
            )
            if not dept_res.scalar_one_or_none():
                raise ValueError("Department does not belong to this enterprise")

        if req.task_id:
            task_res = await db.execute(
                select(Task.id).where(and_(Task.id == req.task_id, Task.enterprise_id == enterprise_id))
            )
            if not task_res.scalar_one_or_none():
                raise ValueError("Task does not belong to this enterprise")

        if req.recipient_type == ActorTypeEnum.AGENT and req.recipient_id:
            agent_res = await db.execute(
                select(Agent.id).where(and_(Agent.id == req.recipient_id, Agent.enterprise_id == enterprise_id))
            )
            if not agent_res.scalar_one_or_none():
                raise ValueError("Recipient agent does not belong to this enterprise")

        # If replying, ensure parent exists in same enterprise
        if req.parent_message_id:
            parent_res = await db.execute(
                select(AgentMessage.id).where(
                    and_(AgentMessage.id == req.parent_message_id, AgentMessage.enterprise_id == enterprise_id)
                )
            )
            if not parent_res.scalar_one_or_none():
                raise ValueError("Parent message not found in this enterprise")

        message = AgentMessage(
            enterprise_id=enterprise_id,
            task_id=req.task_id,
            department_id=req.department_id,
            scope=req.scope,
            sender_type=sender_type,
            sender_id=sender_id,
            recipient_type=req.recipient_type,
            recipient_id=req.recipient_id,
            content=req.content,
            structured_data=req.structured_data,
            parent_message_id=req.parent_message_id,
            is_read=False,
        )
        db.add(message)
        await db.commit()
        await db.refresh(message)

        # Broadcast chat message event
        await EventDispatcher.publish_event(
            db=db,
            enterprise_id=enterprise_id,
            event_type="MESSAGE_SENT",
            entity_type="MESSAGE",
            entity_id=message.id,
            actor_type=sender_type,
            actor_id=sender_id,
            payload={
                "message_id": str(message.id),
                "sender_id": str(sender_id),
                "sender_type": sender_type.value,
                "scope": req.scope.value,
                "content": req.content,
                "task_id": str(req.task_id) if req.task_id else None,
                "department_id": str(req.department_id) if req.department_id else None,
            },
        )

        resolved = await cls._resolve_actor_names(db, [message])
        return MessageResponse(**resolved[0])

    @classmethod
    async def list_channel_messages(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        scope: Optional[MessageScopeEnum] = None,
        department_id: Optional[UUID] = None,
        task_id: Optional[UUID] = None,
        limit: int = 50,
    ) -> List[MessageResponse]:
        """List messages filtered by scope, department, or task with enterprise isolation."""
        conditions = [AgentMessage.enterprise_id == enterprise_id]

        if scope:
            conditions.append(AgentMessage.scope == scope)
        if department_id:
            conditions.append(AgentMessage.department_id == department_id)
        if task_id:
            conditions.append(AgentMessage.task_id == task_id)

        stmt = (
            select(AgentMessage)
            .where(and_(*conditions))
            .order_by(AgentMessage.created_at.asc())
            .limit(limit)
        )
        res = await db.execute(stmt)
        messages = res.scalars().all()

        resolved = await cls._resolve_actor_names(db, list(messages))
        return [MessageResponse(**m) for m in resolved]

    @classmethod
    async def list_direct_messages(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        participant_1_id: UUID,
        participant_2_id: UUID,
        limit: int = 50,
    ) -> List[MessageResponse]:
        """Fetch 1-on-1 direct message conversation history (e.g. Founder & Agent or Manager & Worker)."""
        conditions = [
            AgentMessage.enterprise_id == enterprise_id,
            AgentMessage.scope == MessageScopeEnum.DIRECT,
            or_(
                and_(AgentMessage.sender_id == participant_1_id, AgentMessage.recipient_id == participant_2_id),
                and_(AgentMessage.sender_id == participant_2_id, AgentMessage.recipient_id == participant_1_id),
            ),
        ]

        stmt = (
            select(AgentMessage)
            .where(and_(*conditions))
            .order_by(AgentMessage.created_at.asc())
            .limit(limit)
        )
        res = await db.execute(stmt)
        messages = res.scalars().all()

        resolved = await cls._resolve_actor_names(db, list(messages))
        return [MessageResponse(**m) for m in resolved]

    @classmethod
    async def get_message_thread(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        parent_message_id: UUID,
    ) -> Optional[MessageThreadResponse]:
        """Fetch a root message and all nested threaded replies."""
        parent_stmt = select(AgentMessage).where(
            and_(
                AgentMessage.id == parent_message_id,
                AgentMessage.enterprise_id == enterprise_id,
            )
        )
        parent_res = await db.execute(parent_stmt)
        parent = parent_res.scalar_one_or_none()
        if not parent:
            return None

        replies_stmt = (
            select(AgentMessage)
            .where(
                and_(
                    AgentMessage.parent_message_id == parent_message_id,
                    AgentMessage.enterprise_id == enterprise_id,
                )
            )
            .order_by(AgentMessage.created_at.asc())
        )
        replies_res = await db.execute(replies_stmt)
        replies = replies_res.scalars().all()

        all_msgs = [parent] + list(replies)
        resolved = await cls._resolve_actor_names(db, all_msgs)

        return MessageThreadResponse(
            parent=MessageResponse(**resolved[0]),
            replies=[MessageResponse(**r) for r in resolved[1:]],
        )

    @classmethod
    async def mark_messages_read(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        message_ids: List[UUID],
        actor_id: Optional[UUID] = None,
    ) -> int:
        """Mark messages as read with timestamp."""
        now = datetime.now(timezone.utc)
        conditions = [
            AgentMessage.id.in_(message_ids),
            AgentMessage.enterprise_id == enterprise_id,
            AgentMessage.is_read.is_(False),
        ]
        if actor_id:
            conditions.append(or_(AgentMessage.recipient_id == actor_id, AgentMessage.recipient_id.is_(None)))

        stmt = (
            update(AgentMessage)
            .where(and_(*conditions))
            .values(is_read=True, read_at=now)
        )
        res = await db.execute(stmt)
        await db.commit()
        return res.rowcount
