import math
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set
from uuid import UUID

from sqlalchemy import and_, delete, desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Agent,
    AgentMemory,
    DepartmentRole,
    MemoryAccessLevelEnum,
    MemoryTypeEnum,
    Task,
)
from app.memory.schemas import MemoryCreateRequest, MemoryResponse, MemoryUpdateRequest, WorkingMemoryState


class MemoryService:
    @staticmethod
    def _allowed_access_levels(level: MemoryAccessLevelEnum | str) -> List[MemoryAccessLevelEnum]:
        """Resolve hierarchy of accessible memory levels."""
        val = level.value if isinstance(level, MemoryAccessLevelEnum) else str(level).upper()
        if val in ("EXECUTIVE", "C_LEVEL", "FOUNDER"):
            return [MemoryAccessLevelEnum.OPERATIONAL, MemoryAccessLevelEnum.MANAGERIAL, MemoryAccessLevelEnum.EXECUTIVE]
        elif val in ("MANAGERIAL", "MANAGER", "LEAD"):
            return [MemoryAccessLevelEnum.OPERATIONAL, MemoryAccessLevelEnum.MANAGERIAL]
        else:
            return [MemoryAccessLevelEnum.OPERATIONAL]

    @staticmethod
    def _tokenize(text: str) -> Set[str]:
        return set(re.findall(r"\w+", (text or "").lower()))

    @staticmethod
    def _calculate_relevance(
        memory: AgentMemory,
        query_tokens: Set[str],
        query_tags: Set[str],
        now: datetime,
    ) -> float:
        """Contextual relevance scoring formula combining keyword overlap, tag match, importance, and recency."""
        doc_tokens = MemoryService._tokenize(f"{memory.title} {memory.content}")
        mem_tags = {t.lower() for t in (memory.context_tags or [])}

        keyword_match = 0.0
        if query_tokens:
            common_tokens = query_tokens.intersection(doc_tokens)
            keyword_match = len(common_tokens) / max(len(query_tokens), 1)

        tag_match = 0.0
        if query_tags:
            common_tags = query_tags.intersection(mem_tags)
            tag_match = len(common_tags) * 1.5

        # If neither query nor tags provided, default base is 1.0
        if not query_tokens and not query_tags:
            base_score = 1.0
        else:
            base_score = (keyword_match * 2.0) + tag_match
            if base_score == 0.0:
                return 0.0

        # Importance boost: 0.0 to 5.0 -> multiplier between 1.0 and 2.5
        importance_mult = 1.0 + (min(max(memory.importance_score, 0.0), 5.0) * 0.3)

        # Recency decay: half-life style decay over days
        age_seconds = max((now - memory.updated_at.replace(tzinfo=timezone.utc if memory.updated_at.tzinfo is None else memory.updated_at.tzinfo)).total_seconds(), 0)
        days_ago = age_seconds / 86400.0
        recency_factor = max(0.2, 1.0 / (1.0 + (days_ago * 0.05)))

        return round(base_score * importance_mult * recency_factor, 4)

    @classmethod
    async def create_memory(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        req: MemoryCreateRequest,
    ) -> AgentMemory:
        """Create a persistent agent memory record."""
        memory = AgentMemory(
            enterprise_id=enterprise_id,
            agent_id=req.agent_id,
            memory_type=req.memory_type,
            source_task_id=req.source_task_id,
            title=req.title,
            content=req.content,
            context_tags=req.context_tags,
            importance_score=req.importance_score,
            access_level=req.access_level,
            metadata_payload=req.metadata_payload,
        )
        db.add(memory)
        await db.commit()
        await db.refresh(memory)
        return memory

    @classmethod
    async def get_memory(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        memory_id: UUID,
    ) -> Optional[AgentMemory]:
        """Fetch a specific memory record with enterprise isolation."""
        stmt = select(AgentMemory).where(
            and_(
                AgentMemory.id == memory_id,
                AgentMemory.enterprise_id == enterprise_id,
            )
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    @classmethod
    async def update_memory(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        memory_id: UUID,
        req: MemoryUpdateRequest,
    ) -> Optional[AgentMemory]:
        """Update an existing memory."""
        memory = await cls.get_memory(db, enterprise_id, memory_id)
        if not memory:
            return None

        if req.title is not None:
            memory.title = req.title
        if req.content is not None:
            memory.content = req.content
        if req.context_tags is not None:
            memory.context_tags = req.context_tags
        if req.importance_score is not None:
            memory.importance_score = req.importance_score
        if req.access_level is not None:
            memory.access_level = req.access_level
        if req.metadata_payload is not None:
            memory.metadata_payload = req.metadata_payload

        await db.commit()
        await db.refresh(memory)
        return memory

    @classmethod
    async def delete_memory(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        memory_id: UUID,
    ) -> bool:
        """Delete a memory record with enterprise isolation."""
        stmt = delete(AgentMemory).where(
            and_(
                AgentMemory.id == memory_id,
                AgentMemory.enterprise_id == enterprise_id,
            )
        )
        res = await db.execute(stmt)
        await db.commit()
        return res.rowcount > 0

    @classmethod
    async def retrieve_contextual_memories(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        query: Optional[str] = None,
        tags: Optional[List[str]] = None,
        memory_type: Optional[MemoryTypeEnum] = None,
        agent_id: Optional[UUID] = None,
        access_level: MemoryAccessLevelEnum | str = MemoryAccessLevelEnum.OPERATIONAL,
        limit: int = 10,
    ) -> List[Dict[str, Any]]:
        """Contextually retrieve memories adhering to enterprise isolation, agent ownership, and access level permissions."""
        allowed_levels = cls._allowed_access_levels(access_level)

        conditions = [
            AgentMemory.enterprise_id == enterprise_id,
            AgentMemory.access_level.in_(allowed_levels),
        ]

        if memory_type:
            conditions.append(AgentMemory.memory_type == memory_type)

        if agent_id:
            # An agent can retrieve enterprise-wide memories (agent_id IS NULL) or its own memories
            conditions.append(or_(AgentMemory.agent_id == agent_id, AgentMemory.agent_id.is_(None)))

        stmt = select(AgentMemory).where(and_(*conditions))
        res = await db.execute(stmt)
        candidates = res.scalars().all()

        query_tokens = cls._tokenize(query) if query else set()
        query_tags = {t.lower() for t in (tags or [])}
        now = datetime.now(timezone.utc)

        scored_results: List[Dict[str, Any]] = []
        for mem in candidates:
            score = cls._calculate_relevance(mem, query_tokens, query_tags, now)
            if score > 0.0 or (not query_tokens and not query_tags):
                scored_results.append({
                    "memory": mem,
                    "relevance_score": score,
                })

        # Sort descending by relevance score, then recency
        scored_results.sort(key=lambda x: (x["relevance_score"], x["memory"].updated_at), reverse=True)
        return scored_results[:limit]

    # --- Working Memory Management ---

    @classmethod
    async def get_working_memory(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        task_id: UUID,
        agent_id: UUID,
    ) -> Optional[WorkingMemoryState]:
        """Fetch working scratchpad memory for an active task/agent execution."""
        stmt = select(AgentMemory).where(
            and_(
                AgentMemory.enterprise_id == enterprise_id,
                AgentMemory.source_task_id == task_id,
                AgentMemory.agent_id == agent_id,
                AgentMemory.memory_type == MemoryTypeEnum.WORKING,
            )
        )
        res = await db.execute(stmt)
        memory = res.scalar_one_or_none()
        if not memory:
            return None

        return WorkingMemoryState(
            task_id=task_id,
            agent_id=agent_id,
            scratchpad=memory.metadata_payload.get("scratchpad", {}),
            notes=memory.metadata_payload.get("notes", []),
            updated_at=memory.updated_at,
        )

    @classmethod
    async def save_working_memory(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        task_id: UUID,
        agent_id: UUID,
        scratchpad: Dict[str, Any],
        notes: Optional[List[str]] = None,
    ) -> WorkingMemoryState:
        """Create or update working memory for an active task."""
        stmt = select(AgentMemory).where(
            and_(
                AgentMemory.enterprise_id == enterprise_id,
                AgentMemory.source_task_id == task_id,
                AgentMemory.agent_id == agent_id,
                AgentMemory.memory_type == MemoryTypeEnum.WORKING,
            )
        )
        res = await db.execute(stmt)
        memory = res.scalar_one_or_none()

        payload = {
            "scratchpad": scratchpad,
            "notes": notes or [],
        }

        if memory:
            memory.metadata_payload = payload
            memory.content = f"Working scratchpad state: {list(scratchpad.keys())}"
            memory.updated_at = datetime.now(timezone.utc)
        else:
            memory = AgentMemory(
                enterprise_id=enterprise_id,
                agent_id=agent_id,
                source_task_id=task_id,
                memory_type=MemoryTypeEnum.WORKING,
                title=f"Working Memory - Task {task_id}",
                content=f"Working scratchpad state: {list(scratchpad.keys())}",
                context_tags=["working_memory", f"task_{task_id}"],
                importance_score=1.0,
                access_level=MemoryAccessLevelEnum.OPERATIONAL,
                metadata_payload=payload,
            )
            db.add(memory)

        await db.commit()
        await db.refresh(memory)

        return WorkingMemoryState(
            task_id=task_id,
            agent_id=agent_id,
            scratchpad=scratchpad,
            notes=notes or [],
            updated_at=memory.updated_at,
        )

    @classmethod
    async def clear_working_memory(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        task_id: UUID,
        agent_id: Optional[UUID] = None,
    ) -> bool:
        """Clear temporary working memory when task concludes."""
        conditions = [
            AgentMemory.enterprise_id == enterprise_id,
            AgentMemory.source_task_id == task_id,
            AgentMemory.memory_type == MemoryTypeEnum.WORKING,
        ]
        if agent_id:
            conditions.append(AgentMemory.agent_id == agent_id)

        stmt = delete(AgentMemory).where(and_(*conditions))
        res = await db.execute(stmt)
        await db.commit()
        return res.rowcount > 0

    # --- Automated Task & Review Episodic Memory Recorders ---

    @classmethod
    async def record_task_completion_episode(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        task_id: UUID,
        deliverables: Optional[Dict[str, Any]] = None,
        notes: Optional[str] = None,
    ) -> Optional[AgentMemory]:
        """Automatically synthesize and record an episodic memory from completed task execution."""
        task_stmt = select(Task).where(
            and_(
                Task.id == task_id,
                Task.enterprise_id == enterprise_id,
            )
        )
        res = await db.execute(task_stmt)
        task = res.scalar_one_or_none()
        if not task:
            return None

        # Build context tags
        tags = ["completed_task", str(task.priority.value).lower()]
        if task.assigned_agent_id:
            tags.append(f"agent_{task.assigned_agent_id}")

        content_lines = [
            f"Task: {task.title}",
            f"Description: {task.description or 'No description'}",
            f"Result / Summary: {notes or 'Successfully executed and completed.'}",
        ]
        if deliverables:
            content_lines.append(f"Deliverables Produced: {list(deliverables.keys())}")

        content = "\n".join(content_lines)

        memory = AgentMemory(
            enterprise_id=enterprise_id,
            agent_id=task.assigned_agent_id,
            memory_type=MemoryTypeEnum.EPISODIC,
            source_task_id=task.id,
            title=f"Task Completion: {task.title}",
            content=content,
            context_tags=tags,
            importance_score=3.0 if str(task.priority.value) in ("HIGH", "CRITICAL", "URGENT_CEO") else 2.0,
            access_level=MemoryAccessLevelEnum.OPERATIONAL,
            metadata_payload={
                "task_title": task.title,
                "deliverables": deliverables or {},
                "priority": str(task.priority.value),
            },
        )
        db.add(memory)
        await db.commit()
        await db.refresh(memory)
        return memory

    @classmethod
    async def record_review_feedback_episode(
        cls,
        db: AsyncSession,
        enterprise_id: UUID,
        task_id: UUID,
        feedback_text: str,
        approved: bool,
        reviewer_agent_id: Optional[UUID] = None,
    ) -> Optional[AgentMemory]:
        """Automatically synthesize and record an episodic memory from review feedback or human review."""
        task_stmt = select(Task).where(
            and_(
                Task.id == task_id,
                Task.enterprise_id == enterprise_id,
            )
        )
        res = await db.execute(task_stmt)
        task = res.scalar_one_or_none()
        if not task:
            return None

        status_tag = "review_approved" if approved else "review_rejected"
        tags = ["review_feedback", status_tag]
        if task.assigned_agent_id:
            tags.append(f"worker_{task.assigned_agent_id}")
        if reviewer_agent_id:
            tags.append(f"reviewer_{reviewer_agent_id}")

        content = (
            f"Review for Task: {task.title}\n"
            f"Outcome: {'APPROVED' if approved else 'REVISIONS REQUIRED'}\n"
            f"Review Feedback & Lessons Learned: {feedback_text}"
        )

        memory = AgentMemory(
            enterprise_id=enterprise_id,
            agent_id=task.assigned_agent_id,
            memory_type=MemoryTypeEnum.EPISODIC,
            source_task_id=task.id,
            title=f"Review Feedback: {task.title} ({'Approved' if approved else 'Revisions Required'})",
            content=content,
            context_tags=tags,
            importance_score=4.0 if not approved else 2.5,  # Mistakes/rejections have high importance to learn from
            access_level=MemoryAccessLevelEnum.OPERATIONAL,
            metadata_payload={
                "task_title": task.title,
                "approved": approved,
                "feedback": feedback_text,
                "reviewer_agent_id": str(reviewer_agent_id) if reviewer_agent_id else None,
            },
        )
        db.add(memory)
        await db.commit()
        await db.refresh(memory)
        return memory
