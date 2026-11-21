import uuid
from typing import Any, Dict
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.virtual_hq.schemas import AgentMoveRequest, VirtualHQStateResponse
from app.virtual_hq.service import VirtualHQService

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}/virtual-hq",
    tags=["Virtual Headquarters"],
)


@router.get("", response_model=VirtualHQStateResponse)
async def get_virtual_hq_state(
    enterprise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> VirtualHQStateResponse:
    """Retrieve 2D isometric virtual headquarters layout, dynamic department rooms, workstations, and live agent positions."""
    return await VirtualHQService.get_virtual_hq_state(db, enterprise_id, current_user.id)


@router.post("/agents/{agent_id}/move", response_model=Dict[str, Any])
async def move_agent_to_room(
    enterprise_id: uuid.UUID,
    agent_id: uuid.UUID,
    payload: AgentMoveRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Command an agent avatar to walk/transition to a designated room (e.g. Boardroom or Workstation)."""
    return await VirtualHQService.move_agent_to_room(
        db, enterprise_id, current_user.id, agent_id, payload.target_room_id
    )
