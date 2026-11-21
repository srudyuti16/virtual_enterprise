import uuid
from typing import List, Optional
from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.tasks.schemas import (
    KanbanBoardResponse,
    ProjectCreateRequest,
    ProjectResponse,
    ProjectUpdateRequest,
    TaskCreateRequest,
    TaskDependencyCreateRequest,
    TaskDetailResponse,
    TaskReviewRequest,
    TaskStatusTransitionRequest,
    TaskSummaryResponse,
    TaskUpdateRequest,
)
from app.tasks.service import ProjectTaskService

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}",
    tags=["Projects & Tasks"],
)


# ==============================================================================
# PROJECT ENDPOINTS
# ==============================================================================

@router.post("/projects", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    enterprise_id: uuid.UUID,
    payload: ProjectCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Create a new strategic enterprise project."""
    service = ProjectTaskService(db)
    return await service.create_project(enterprise_id, current_user.id, payload)


@router.get("/projects", response_model=List[ProjectResponse])
async def list_projects(
    enterprise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[ProjectResponse]:
    """Retrieve all projects for this enterprise with progress metrics."""
    service = ProjectTaskService(db)
    return await service.list_projects(enterprise_id, current_user.id)


@router.get("/projects/{project_id}", response_model=ProjectResponse)
async def get_project(
    enterprise_id: uuid.UUID,
    project_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Retrieve details and task completion metrics for a single project."""
    service = ProjectTaskService(db)
    return await service.get_project(enterprise_id, project_id, current_user.id)


@router.put("/projects/{project_id}", response_model=ProjectResponse)
@router.patch("/projects/{project_id}", response_model=ProjectResponse)
async def update_project(
    enterprise_id: uuid.UUID,
    project_id: uuid.UUID,
    payload: ProjectUpdateRequest = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Update project status, budget, timeline or description."""
    service = ProjectTaskService(db)
    return await service.update_project(enterprise_id, project_id, current_user.id, payload)


# ==============================================================================
# TASK ENDPOINTS
# ==============================================================================

@router.post("/tasks", response_model=TaskDetailResponse, status_code=status.HTTP_201_CREATED)
async def create_task(
    enterprise_id: uuid.UUID,
    payload: TaskCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDetailResponse:
    """Create a new task with initial dependencies and automatic readiness evaluation."""
    service = ProjectTaskService(db)
    return await service.create_task(enterprise_id, current_user.id, payload)


@router.get("/tasks", response_model=List[TaskSummaryResponse])
async def list_tasks(
    enterprise_id: uuid.UUID,
    project_id: Optional[uuid.UUID] = Query(None, description="Filter by project"),
    department_id: Optional[uuid.UUID] = Query(None, description="Filter by department"),
    assigned_agent_id: Optional[uuid.UUID] = Query(None, description="Filter by assigned agent"),
    status: Optional[str] = Query(None, description="Filter by status (BACKLOG, READY, IN_PROGRESS, etc.)"),
    priority: Optional[str] = Query(None, description="Filter by priority (LOW, MEDIUM, HIGH, CRITICAL)"),
    search: Optional[str] = Query(None, description="Search task title and description"),
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[TaskSummaryResponse]:
    """List enterprise tasks with multi-criteria filtering."""
    service = ProjectTaskService(db)
    return await service.list_tasks(
        enterprise_id=enterprise_id,
        user_id=current_user.id,
        project_id=project_id,
        department_id=department_id,
        assigned_agent_id=assigned_agent_id,
        task_status=status,
        priority=priority,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/tasks/kanban", response_model=KanbanBoardResponse)
async def get_kanban_board(
    enterprise_id: uuid.UUID,
    project_id: Optional[uuid.UUID] = Query(None, description="Filter Kanban by project"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> KanbanBoardResponse:
    """Retrieve tasks aggregated into standard Kanban lanes."""
    service = ProjectTaskService(db)
    return await service.get_kanban_board(enterprise_id, current_user.id, project_id)


@router.get("/tasks/{task_id}", response_model=TaskDetailResponse)
async def get_task_detail(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDetailResponse:
    """Retrieve full task specifications, dependencies, deliverables, and audit history."""
    service = ProjectTaskService(db)
    return await service.get_task(enterprise_id, task_id, current_user.id)


@router.put("/tasks/{task_id}", response_model=TaskDetailResponse)
@router.patch("/tasks/{task_id}", response_model=TaskDetailResponse)
async def update_task(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    payload: TaskUpdateRequest = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDetailResponse:
    """Update task metadata, priority, deadline, agent assignment, or input artifacts."""
    service = ProjectTaskService(db)
    return await service.update_task(enterprise_id, task_id, current_user.id, payload)


@router.post("/tasks/{task_id}/dependencies", response_model=TaskDetailResponse, status_code=status.HTTP_201_CREATED)
async def add_task_dependency(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    payload: TaskDependencyCreateRequest = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDetailResponse:
    """Add a prerequisite dependency with graph cycle validation and automatic status re-evaluation."""
    service = ProjectTaskService(db)
    return await service.add_task_dependency(enterprise_id, task_id, current_user.id, payload)


@router.delete("/tasks/{task_id}/dependencies/{depends_on_task_id}", response_model=TaskDetailResponse)
async def remove_task_dependency(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    depends_on_task_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDetailResponse:
    """Remove a prerequisite dependency with automatic task readiness re-evaluation."""
    service = ProjectTaskService(db)
    return await service.remove_task_dependency(enterprise_id, task_id, depends_on_task_id, current_user.id)


@router.post("/tasks/{task_id}/review", response_model=TaskDetailResponse)
async def review_task(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    payload: TaskReviewRequest = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDetailResponse:
    """Handle deliverables review workflow: submit deliverables, approve completion, or request revisions."""
    service = ProjectTaskService(db)
    return await service.review_task(enterprise_id, task_id, current_user.id, payload)


@router.post("/tasks/{task_id}/status", response_model=TaskDetailResponse)
async def transition_task_status(
    enterprise_id: uuid.UUID,
    task_id: uuid.UUID,
    payload: TaskStatusTransitionRequest = Body(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDetailResponse:
    """Transition task lifecycle status with dependency blocking validation and downstream cascading."""
    service = ProjectTaskService(db)
    return await service.transition_task_status(enterprise_id, task_id, current_user.id, payload)
