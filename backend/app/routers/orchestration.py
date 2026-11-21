import uuid
from typing import Any, Dict, Optional
from fastapi import APIRouter, Body, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.orchestration.engine import MultiAgentOrchestrationEngine

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}/tasks/{task_id}/orchestrate",
    tags=["Multi-Agent Orchestration"],
)


class WorkflowExecuteRequest(BaseModel):
    max_iterations: int = Field(default=3, ge=1, le=10, description="Maximum revision cycles before escalation")
    timeout_seconds: int = Field(default=60, ge=5, le=300, description="Workflow timeout guardrail in seconds")


class WorkflowResumeRequest(BaseModel):
    action: str = Field(..., description="'approve' or 'request_changes'")
    feedback_notes: Optional[str] = Field(default=None, description="Founder CEO feedback commentary")


@router.post("", status_code=status.HTTP_200_OK)
async def execute_task_orchestration(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    payload: WorkflowExecuteRequest = Body(default_factory=WorkflowExecuteRequest),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Trigger the genuine three-agent (Manager, Researcher, Reviewer) LangGraph orchestration workflow."""
    engine = MultiAgentOrchestrationEngine(db=db)
    return await engine.execute_task_workflow(
        enterprise_id=enterprise_id,
        task_id=task_id,
        user_id=current_user.id,
        max_iterations=payload.max_iterations,
        timeout_seconds=payload.timeout_seconds,
    )


@router.post("/resume", status_code=status.HTTP_200_OK)
async def resume_task_orchestration(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    payload: WorkflowResumeRequest = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Resume a paused workflow from its persistent database checkpoint upon founder approval or feedback."""
    engine = MultiAgentOrchestrationEngine(db=db)
    return await engine.resume_workflow(
        enterprise_id=enterprise_id,
        task_id=task_id,
        user_id=current_user.id,
        action=payload.action,
        feedback_notes=payload.feedback_notes,
    )


@router.get("/status", status_code=status.HTTP_200_OK)
async def get_orchestration_status(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Retrieve the latest checkpoint, decisions, tool calls, and audit trail for a task's workflow."""
    engine = MultiAgentOrchestrationEngine(db=db)
    return await engine.get_workflow_status(
        enterprise_id=enterprise_id,
        task_id=task_id,
        user_id=current_user.id,
    )
