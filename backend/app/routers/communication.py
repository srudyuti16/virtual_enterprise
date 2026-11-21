import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import ActorTypeEnum, Enterprise, MessageScopeEnum, User
from app.communication.schemas import (
    MarkMessagesReadRequest,
    MessageCreateRequest,
    MessageResponse,
    MessageThreadResponse,
)
from app.communication.service import CommunicationService

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}/messages",
    tags=["Enterprise Communication"],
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


@router.post("", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def send_message(
    enterprise_id: uuid.UUID,
    payload: MessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    """Send an enterprise communication message (Founder to Agent, Department Channel, or Task Thread)."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    try:
        return await CommunicationService.send_message(
            db=db,
            enterprise_id=enterprise_id,
            sender_type=ActorTypeEnum.CEO,
            sender_id=current_user.id,
            req=payload,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/channel", response_model=List[MessageResponse])
async def list_channel_messages(
    enterprise_id: uuid.UUID,
    scope: Optional[MessageScopeEnum] = Query(None),
    department_id: Optional[uuid.UUID] = Query(None),
    task_id: Optional[uuid.UUID] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[MessageResponse]:
    """List messages across an enterprise department channel, task thread, or broadcast."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    return await CommunicationService.list_channel_messages(
        db=db,
        enterprise_id=enterprise_id,
        scope=scope,
        department_id=department_id,
        task_id=task_id,
        limit=limit,
    )


@router.get("/direct/{participant_id}", response_model=List[MessageResponse])
async def list_direct_messages(
    enterprise_id: uuid.UUID,
    participant_id: uuid.UUID,
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[MessageResponse]:
    """List direct 1-on-1 message history between the founder and a specific AI agent."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    return await CommunicationService.list_direct_messages(
        db=db,
        enterprise_id=enterprise_id,
        participant_1_id=current_user.id,
        participant_2_id=participant_id,
        limit=limit,
    )


@router.get("/thread/{parent_message_id}", response_model=MessageThreadResponse)
async def get_message_thread(
    enterprise_id: uuid.UUID,
    parent_message_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageThreadResponse:
    """Retrieve a parent message and all its nested reply comments."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    thread = await CommunicationService.get_message_thread(
        db=db,
        enterprise_id=enterprise_id,
        parent_message_id=parent_message_id,
    )
    if not thread:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message thread not found.")
    return thread


@router.post("/read", response_model=dict)
async def mark_messages_read(
    enterprise_id: uuid.UUID,
    payload: MarkMessagesReadRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Mark designated messages as read."""
    await _verify_enterprise_ownership(db, enterprise_id, current_user.id)
    marked_count = await CommunicationService.mark_messages_read(
        db=db,
        enterprise_id=enterprise_id,
        message_ids=payload.message_ids,
        actor_id=current_user.id,
    )
    return {"marked_count": marked_count}
