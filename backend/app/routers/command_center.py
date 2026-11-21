import uuid
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.command_center.schemas import (
    ApprovalDecisionRequest,
    CommandBarExecuteRequest,
    CommandBarParseRequest,
    CompanyPauseRequest,
    ExecutiveOverviewResponse,
    PendingApprovalItem,
    StructuredExecutiveAction,
)
from app.command_center.service import CEOCommandCenterService
from app.database import get_db
from app.infrastructure.llm.base import LLMProviderInterface
from app.infrastructure.llm.factory import get_llm_provider
from app.models import User

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}/command-center",
    tags=["CEO Command Center"],
)


@router.get("/overview", response_model=ExecutiveOverviewResponse)
async def get_executive_overview(
    enterprise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ExecutiveOverviewResponse:
    """Retrieve comprehensive executive dashboard metrics, business health, workforce stats, project progress, and activity."""
    return await CEOCommandCenterService.get_executive_overview(db, enterprise_id, current_user.id)


@router.get("/approvals", response_model=List[PendingApprovalItem])
async def get_pending_approvals(
    enterprise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[PendingApprovalItem]:
    """Retrieve all pending approvals requiring executive CEO review and decision."""
    return await CEOCommandCenterService.get_pending_approvals(db, enterprise_id, current_user.id)


@router.post("/approvals/{approval_id}/decide", response_model=Dict[str, Any])
async def decide_approval(
    enterprise_id: uuid.UUID,
    approval_id: str,
    payload: ApprovalDecisionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Apply founder approval decision (APPROVE, REJECT, MODIFY) on pending deliverable or governance request."""
    return await CEOCommandCenterService.decide_approval(
        db, enterprise_id, current_user.id, approval_id, payload
    )


@router.post("/pause", response_model=Dict[str, Any])
async def toggle_company_pause(
    enterprise_id: uuid.UUID,
    payload: CompanyPauseRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Company-wide pause/resume controls: halt or restore all autonomous AI employee operations."""
    return await CEOCommandCenterService.toggle_company_pause(
        db, enterprise_id, current_user.id, pause=payload.pause, reason=payload.reason
    )


@router.post("/command/parse", response_model=StructuredExecutiveAction)
async def parse_command_bar_instruction(
    enterprise_id: uuid.UUID,
    payload: CommandBarParseRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    llm: LLMProviderInterface = Depends(get_llm_provider),
) -> StructuredExecutiveAction:
    """Translate natural-language founder instruction into a structured executive action with permission & confirmation validation."""
    action = await CEOCommandCenterService.parse_command_bar_instruction(
        db, enterprise_id, current_user.id, payload.instruction, llm
    )
    if payload.execute_immediately and not action.requires_confirmation and action.action_type != "UNKNOWN":
        action = await CEOCommandCenterService.execute_executive_action(
            db, enterprise_id, current_user.id, action
        )
    return action


@router.post("/command/execute", response_model=StructuredExecutiveAction)
async def execute_executive_action(
    enterprise_id: uuid.UUID,
    payload: CommandBarExecuteRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StructuredExecutiveAction:
    """Execute a validated executive action on the live enterprise infrastructure."""
    return await CEOCommandCenterService.execute_executive_action(
        db, enterprise_id, current_user.id, payload.action
    )
