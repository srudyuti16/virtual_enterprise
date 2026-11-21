import uuid
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import Enterprise, MemoryAccessLevelEnum, MemoryTypeEnum, User
from app.memory.schemas import (
    MemoryCreateRequest,
    MemoryResponse,
    MemorySearchRequest,
    MemoryUpdateRequest,
    WorkingMemoryState,
)
from app.memory.service import MemoryService

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}/memories",
    tags=["Agent Memory"],
)


async def _verify_enterprise_ownership(
    db: AsyncSession, enterprise_id: uuid.UUID, user_id: uuid.UUID
) -> Enterprise:
    stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
    enterprise = (await db.execute(stmt)).scalar_one_or_none()
    if not enterprise:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enterprise not found.")
    if enterprise.owner_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden: You do not own this enterprise.",
        )
    return enterprise


@router.post("", response_model=MemoryResponse, status_code=status.HTTP_201_CREATED)
async def create_memory(
    enterprise_id: uuid.UUID,
    payload: MemoryCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MemoryResponse:
    """Create a persistent memory entry (working, episodic, or semantic) for the enterprise."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    mem = await MemoryService.create_memory(db, enterprise_id, payload)
    return MemoryResponse.model_validate(mem)


@router.get("/{memory_id}", response_model=MemoryResponse)
async def get_memory(
    enterprise_id: uuid.UUID,
    memory_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MemoryResponse:
    """Retrieve an individual memory record with enterprise isolation."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    mem = await MemoryService.get_memory(db, enterprise_id, memory_id)
    if not mem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory record not found.")
    return MemoryResponse.model_validate(mem)


@router.put("/{memory_id}", response_model=MemoryResponse)
async def update_memory(
    enterprise_id: uuid.UUID,
    memory_id: uuid.UUID,
    payload: MemoryUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MemoryResponse:
    """Update a memory record."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    mem = await MemoryService.update_memory(db, enterprise_id, memory_id, payload)
    if not mem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory record not found.")
    return MemoryResponse.model_validate(mem)


@router.delete("/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_memory(
    enterprise_id: uuid.UUID,
    memory_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete a memory record."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    deleted = await MemoryService.delete_memory(db, enterprise_id, memory_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory record not found.")


@router.post("/retrieve", response_model=List[MemoryResponse])
async def retrieve_memories(
    enterprise_id: uuid.UUID,
    payload: MemorySearchRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[MemoryResponse]:
    """Contextually retrieve memories matching query, tags, access hierarchy, and importance scoring."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    results = await MemoryService.retrieve_contextual_memories(
        db=db,
        enterprise_id=enterprise_id,
        query=payload.query,
        tags=payload.tags,
        memory_type=payload.memory_type,
        agent_id=payload.agent_id,
        access_level=payload.max_access_level or MemoryAccessLevelEnum.EXECUTIVE,
        limit=payload.limit,
    )
    responses = []
    for item in results:
        mem = item["memory"]
        resp = MemoryResponse.model_validate(mem)
        resp.relevance_score = item["relevance_score"]
        responses.append(resp)
    return responses


@router.get("/working/{task_id}/{agent_id}", response_model=Optional[WorkingMemoryState])
async def get_working_memory(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    agent_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Optional[WorkingMemoryState]:
    """Retrieve fast working memory scratchpad for an active task/agent execution."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    return await MemoryService.get_working_memory(db, enterprise_id, task_id, agent_id)


@router.post("/working/{task_id}/{agent_id}", response_model=WorkingMemoryState)
async def save_working_memory(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    agent_id: uuid.UUID,
    payload: Dict[str, Any] = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WorkingMemoryState:
    """Save or update working scratchpad memory."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    scratchpad = payload.get("scratchpad", {})
    notes = payload.get("notes", [])
    return await MemoryService.save_working_memory(
        db, enterprise_id, task_id, agent_id, scratchpad, notes
    )


@router.delete("/working/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def clear_working_memory(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    agent_id: Optional[uuid.UUID] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Clear working memory scratchpad for a completed or aborted task."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    await MemoryService.clear_working_memory(db, enterprise_id, task_id, agent_id)
