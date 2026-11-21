import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    ActorTypeEnum,
    Agent,
    Department,
    Enterprise,
    Project,
    ProjectStatusEnum,
    Task,
    TaskDependency,
    TaskDependencyTypeEnum,
    TaskPriorityEnum,
    TaskStatusEnum,
)
from app.tasks.schemas import (
    KanbanBoardResponse,
    KanbanColumn,
    ProjectCreateRequest,
    ProjectResponse,
    ProjectUpdateRequest,
    TaskCreateRequest,
    TaskDependencyCreateRequest,
    TaskDependencyResponse,
    TaskDetailResponse,
    TaskReviewRequest,
    TaskStatusTransitionRequest,
    TaskSummaryResponse,
    TaskUpdateRequest,
)
from app.tasks.validator import (
    CircularDependencyError,
    check_dependencies_satisfied,
    detect_circular_dependency,
)
from app.realtime.service import EventDispatcher


class ProjectTaskService:
    """Service orchestrating business projects, task lifecycles, dependencies,
    agent assignments, and review/approval workflows.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def _verify_enterprise_ownership(
        self,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> Enterprise:
        stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
        enterprise = (await self.db.execute(stmt)).scalar_one_or_none()
        if not enterprise:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enterprise not found.")
        if enterprise.owner_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You do not have permission to manage tasks in this enterprise.",
            )
        return enterprise

    # ==========================================================================
    # PROJECT OPERATIONS
    # ==========================================================================

    async def create_project(
        self,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        payload: ProjectCreateRequest,
    ) -> ProjectResponse:
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        project = Project(
            id=uuid.uuid4(),
            enterprise_id=enterprise_id,
            name=payload.name.strip(),
            description=payload.description,
            status=payload.status,
            target_deadline=payload.target_deadline,
            budget_allocated=payload.budget_allocated,
            budget_spent=0.0,
        )
        self.db.add(project)
        await self.db.commit()
        await self.db.refresh(project)

        return ProjectResponse(
            id=project.id,
            enterprise_id=project.enterprise_id,
            name=project.name,
            description=project.description,
            status=project.status,
            target_deadline=project.target_deadline,
            budget_allocated=float(project.budget_allocated),
            budget_spent=float(project.budget_spent),
            total_tasks=0,
            completed_tasks=0,
            progress_percentage=0.0,
            created_at=project.created_at,
            updated_at=project.updated_at,
        )

    async def list_projects(
        self,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> List[ProjectResponse]:
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = (
            select(Project)
            .where(Project.enterprise_id == enterprise_id)
            .order_by(Project.created_at.desc())
        )
        projects = (await self.db.execute(stmt)).scalars().all()

        results: List[ProjectResponse] = []
        for p in projects:
            # Task counts
            stmt_total = select(func.count(Task.id)).where(Task.project_id == p.id)
            total_tasks = (await self.db.execute(stmt_total)).scalar() or 0

            stmt_comp = select(func.count(Task.id)).where(
                Task.project_id == p.id,
                Task.status == TaskStatusEnum.COMPLETED,
            )
            completed_tasks = (await self.db.execute(stmt_comp)).scalar() or 0

            progress = (completed_tasks / total_tasks * 100.0) if total_tasks > 0 else 0.0

            results.append(
                ProjectResponse(
                    id=p.id,
                    enterprise_id=p.enterprise_id,
                    name=p.name,
                    description=p.description,
                    status=p.status,
                    target_deadline=p.target_deadline,
                    budget_allocated=float(p.budget_allocated),
                    budget_spent=float(p.budget_spent),
                    total_tasks=total_tasks,
                    completed_tasks=completed_tasks,
                    progress_percentage=round(progress, 1),
                    created_at=p.created_at,
                    updated_at=p.updated_at,
                )
            )

        return results

    async def get_project(
        self,
        enterprise_id: uuid.UUID,
        project_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> ProjectResponse:
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = select(Project).where(
            Project.id == project_id,
            Project.enterprise_id == enterprise_id,
        )
        project = (await self.db.execute(stmt)).scalar_one_or_none()
        if not project:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

        stmt_total = select(func.count(Task.id)).where(Task.project_id == project.id)
        total_tasks = (await self.db.execute(stmt_total)).scalar() or 0

        stmt_comp = select(func.count(Task.id)).where(
            Task.project_id == project.id,
            Task.status == TaskStatusEnum.COMPLETED,
        )
        completed_tasks = (await self.db.execute(stmt_comp)).scalar() or 0
        progress = (completed_tasks / total_tasks * 100.0) if total_tasks > 0 else 0.0

        return ProjectResponse(
            id=project.id,
            enterprise_id=project.enterprise_id,
            name=project.name,
            description=project.description,
            status=project.status,
            target_deadline=project.target_deadline,
            budget_allocated=float(project.budget_allocated),
            budget_spent=float(project.budget_spent),
            total_tasks=total_tasks,
            completed_tasks=completed_tasks,
            progress_percentage=round(progress, 1),
            created_at=project.created_at,
            updated_at=project.updated_at,
        )

    async def update_project(
        self,
        enterprise_id: uuid.UUID,
        project_id: uuid.UUID,
        user_id: uuid.UUID,
        payload: ProjectUpdateRequest,
    ) -> ProjectResponse:
        await self._verify_enterprise_ownership(enterprise_id, user_id)
        stmt = select(Project).where(
            Project.id == project_id,
            Project.enterprise_id == enterprise_id,
        )
        project = (await self.db.execute(stmt)).scalar_one_or_none()
        if not project:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

        if payload.name is not None:
            project.name = payload.name.strip()
        if payload.description is not None:
            project.description = payload.description
        if payload.status is not None:
            project.status = payload.status
        if payload.target_deadline is not None:
            project.target_deadline = payload.target_deadline
        if payload.budget_allocated is not None:
            project.budget_allocated = payload.budget_allocated
        if payload.budget_spent is not None:
            project.budget_spent = payload.budget_spent

        project.updated_at = datetime.now(timezone.utc)
        await self.db.commit()
        return await self.get_project(enterprise_id, project_id, user_id)

    # ==========================================================================
    # TASK OPERATIONS
    # ==========================================================================

    async def create_task(
        self,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        payload: TaskCreateRequest,
    ) -> TaskDetailResponse:
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        # 1. Validate department if provided
        department_id = payload.department_id
        if department_id:
            stmt_dept = select(Department).where(
                Department.id == department_id,
                Department.enterprise_id == enterprise_id,
            )
            if not (await self.db.execute(stmt_dept)).scalar_one_or_none():
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Department does not exist in this enterprise.")

        # 2. Validate agent assignment if provided
        if payload.assigned_agent_id:
            stmt_agent = select(Agent).where(
                Agent.id == payload.assigned_agent_id,
                Agent.enterprise_id == enterprise_id,
            )
            assigned_agent = (await self.db.execute(stmt_agent)).scalar_one_or_none()
            if not assigned_agent:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assigned agent does not exist in this enterprise.")
            if not department_id and assigned_agent.department_id:
                department_id = assigned_agent.department_id

        if not department_id:
            stmt_first_dept = select(Department).where(Department.enterprise_id == enterprise_id).order_by(Department.created_at.asc())
            dept = (await self.db.execute(stmt_first_dept)).scalars().first()
            if dept:
                department_id = dept.id
            else:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No department found in this enterprise.")

        # 3. Validate project if provided
        if payload.project_id:
            stmt_proj = select(Project).where(
                Project.id == payload.project_id,
                Project.enterprise_id == enterprise_id,
            )
            if not (await self.db.execute(stmt_proj)).scalar_one_or_none():
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Project does not exist in this enterprise.")

        task_id = uuid.uuid4()
        initial_history = [{
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "from_status": None,
            "to_status": TaskStatusEnum.BACKLOG.value,
            "action": "CREATED",
            "note": "Task created by CEO.",
            "actor": "CEO",
        }]

        task = Task(
            id=task_id,
            enterprise_id=enterprise_id,
            project_id=payload.project_id,
            department_id=department_id,
            assigned_agent_id=payload.assigned_agent_id,
            created_by_actor_type=ActorTypeEnum.CEO,
            created_by_actor_id=user_id,
            title=payload.title.strip(),
            description=(payload.description or "").strip(),
            status=TaskStatusEnum.BACKLOG,
            priority=payload.priority,
            deadline=payload.deadline,
            requires_approval=payload.requires_approval,
            input_artifacts=payload.input_artifacts,
            output_artifacts={},
            history=initial_history,
        )
        self.db.add(task)
        await self.db.flush()

        # 4. Process dependencies
        if payload.dependency_task_ids:
            for dep_id in payload.dependency_task_ids:
                if dep_id == task_id:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A task cannot depend on itself.")

                stmt_dep = select(Task).where(Task.id == dep_id, Task.enterprise_id == enterprise_id)
                if not (await self.db.execute(stmt_dep)).scalar_one_or_none():
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Prerequisite task {dep_id} does not exist.")

                try:
                    await detect_circular_dependency(self.db, task_id, dep_id)
                except CircularDependencyError as exc:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

                dep_record = TaskDependency(
                    id=uuid.uuid4(),
                    task_id=task_id,
                    depends_on_task_id=dep_id,
                    dependency_type=TaskDependencyTypeEnum.BLOCKING,
                )
                self.db.add(dep_record)

            await self.db.flush()

            # Determine initial status: PENDING_DEPENDENCIES if blocking prerequisites incomplete
            satisfied, total_blk, unsatisfied = await check_dependencies_satisfied(self.db, task_id)
            if not satisfied:
                task.status = TaskStatusEnum.PENDING_DEPENDENCIES
            else:
                task.status = TaskStatusEnum.READY
        else:
            task.status = TaskStatusEnum.READY

        task.history.append({
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "from_status": TaskStatusEnum.BACKLOG.value,
            "to_status": task.status.value,
            "action": "DEPENDENCY_EVALUATION",
            "note": f"Initial state evaluated to {task.status.value}.",
            "actor": "SYSTEM",
        })

        await self.db.commit()

        # Broadcast task creation
        await EventDispatcher.publish_event(
            db=self.db,
            enterprise_id=enterprise_id,
            event_type="TASK_CREATED",
            entity_type="TASK",
            entity_id=task.id,
            actor_type=ActorTypeEnum.CEO if user_id else ActorTypeEnum.SYSTEM,
            actor_id=user_id,
            payload={
                "task_id": str(task.id),
                "title": task.title,
                "status": task.status.value,
                "priority": task.priority.value,
                "assigned_agent_id": str(task.assigned_agent_id) if task.assigned_agent_id else None,
                "project_id": str(task.project_id) if task.project_id else None,
            },
        )

        return await self.get_task(enterprise_id, task_id, user_id)

    async def get_task(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> TaskDetailResponse:
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = (
            select(Task)
            .where(Task.id == task_id, Task.enterprise_id == enterprise_id)
            .options(
                selectinload(Task.department),
                selectinload(Task.project),
                selectinload(Task.assigned_agent),
                selectinload(Task.dependencies).selectinload(TaskDependency.depends_on_task),
                selectinload(Task.dependents).selectinload(TaskDependency.task),
            )
        )
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        # Format dependencies
        deps_list: List[TaskDependencyResponse] = []
        for d in task.dependencies:
            deps_list.append(
                TaskDependencyResponse(
                    id=d.id,
                    task_id=d.task_id,
                    depends_on_task_id=d.depends_on_task_id,
                    depends_on_task_title=d.depends_on_task.title if d.depends_on_task else None,
                    depends_on_task_status=d.depends_on_task.status if d.depends_on_task else None,
                    dependency_type=d.dependency_type,
                    created_at=d.created_at,
                )
            )

        # Format dependents (tasks waiting on this task)
        dependents_list: List[TaskDependencyResponse] = []
        for d in task.dependents:
            dependents_list.append(
                TaskDependencyResponse(
                    id=d.id,
                    task_id=d.task_id,
                    depends_on_task_id=d.depends_on_task_id,
                    depends_on_task_title=d.task.title if d.task else None,
                    depends_on_task_status=d.task.status if d.task else None,
                    dependency_type=d.dependency_type,
                    created_at=d.created_at,
                )
            )

        return TaskDetailResponse(
            id=task.id,
            enterprise_id=task.enterprise_id,
            project_id=task.project_id,
            project_name=task.project.name if task.project else None,
            department_id=task.department_id,
            department_code=task.department.code if task.department else "GEN",
            department_name=task.department.name if task.department else "General",
            assigned_agent_id=task.assigned_agent_id,
            assigned_agent_name=task.assigned_agent.name if task.assigned_agent else None,
            assigned_agent_callsign=task.assigned_agent.callsign if task.assigned_agent else None,
            assigned_agent_avatar=task.assigned_agent.avatar_url if task.assigned_agent else None,
            created_by_actor_type=task.created_by_actor_type,
            created_by_actor_id=task.created_by_actor_id,
            title=task.title,
            description=task.description,
            status=task.status,
            priority=task.priority,
            depth=task.depth,
            requires_approval=task.requires_approval,
            approved_by=task.approved_by,
            approved_at=task.approved_at,
            review_notes=task.review_notes,
            input_artifacts=task.input_artifacts or {},
            output_artifacts=task.output_artifacts or {},
            deliverables=task.output_artifacts or {},
            error_details=task.error_details,
            deadline=task.deadline,
            started_at=task.started_at,
            completed_at=task.completed_at,
            dependencies=deps_list,
            dependents=dependents_list,
            history=task.history or [],
            created_at=task.created_at,
            updated_at=task.updated_at,
        )

    async def list_tasks(
        self,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        project_id: Optional[uuid.UUID] = None,
        department_id: Optional[uuid.UUID] = None,
        assigned_agent_id: Optional[uuid.UUID] = None,
        task_status: Optional[str] = None,
        priority: Optional[str] = None,
        search: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> List[TaskSummaryResponse]:
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = (
            select(Task)
            .where(Task.enterprise_id == enterprise_id)
            .options(
                selectinload(Task.department),
                selectinload(Task.project),
                selectinload(Task.assigned_agent),
                selectinload(Task.dependencies).selectinload(TaskDependency.depends_on_task),
            )
            .order_by(Task.created_at.desc())
        )

        if project_id:
            stmt = stmt.where(Task.project_id == project_id)
        if department_id:
            stmt = stmt.where(Task.department_id == department_id)
        if assigned_agent_id:
            stmt = stmt.where(Task.assigned_agent_id == assigned_agent_id)
        if task_status:
            stmt = stmt.where(Task.status == task_status.upper())
        if priority:
            stmt = stmt.where(Task.priority == priority.upper())
        if search:
            pattern = f"%{search.strip().lower()}%"
            stmt = stmt.where(
                or_(
                    Task.title.ilike(pattern),
                    Task.description.ilike(pattern),
                )
            )

        stmt = stmt.offset(offset).limit(limit)
        tasks = (await self.db.execute(stmt)).scalars().all()

        summaries: List[TaskSummaryResponse] = []
        for t in tasks:
            blocking_count = sum(1 for d in t.dependencies if d.dependency_type == TaskDependencyTypeEnum.BLOCKING)
            unsatisfied_count = sum(
                1 for d in t.dependencies
                if d.dependency_type == TaskDependencyTypeEnum.BLOCKING and d.depends_on_task and d.depends_on_task.status != TaskStatusEnum.COMPLETED
            )

            summaries.append(
                TaskSummaryResponse(
                    id=t.id,
                    enterprise_id=t.enterprise_id,
                    project_id=t.project_id,
                    project_name=t.project.name if t.project else None,
                    department_id=t.department_id,
                    department_code=t.department.code if t.department else "GEN",
                    assigned_agent_id=t.assigned_agent_id,
                    assigned_agent_name=t.assigned_agent.name if t.assigned_agent else None,
                    assigned_agent_callsign=t.assigned_agent.callsign if t.assigned_agent else None,
                    title=t.title,
                    status=t.status,
                    priority=t.priority,
                    requires_approval=t.requires_approval,
                    deadline=t.deadline,
                    blocking_dependencies_count=blocking_count,
                    unsatisfied_dependencies_count=unsatisfied_count,
                    has_output_artifacts=bool(t.output_artifacts and len(t.output_artifacts) > 0),
                    created_at=t.created_at,
                    updated_at=t.updated_at,
                )
            )

        return summaries

    async def update_task(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        user_id: uuid.UUID,
        payload: TaskUpdateRequest,
    ) -> TaskDetailResponse:
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = select(Task).where(Task.id == task_id, Task.enterprise_id == enterprise_id)
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        history_notes: List[str] = []

        if payload.title is not None and payload.title != task.title:
            task.title = payload.title.strip()
            history_notes.append("Title updated.")
        if payload.description is not None:
            task.description = payload.description.strip()
        if payload.priority is not None and payload.priority != task.priority:
            history_notes.append(f"Priority changed to {payload.priority.value}.")
            task.priority = payload.priority
        if payload.deadline is not None:
            task.deadline = payload.deadline
            history_notes.append("Deadline updated.")
        if payload.requires_approval is not None:
            task.requires_approval = payload.requires_approval
        if payload.input_artifacts is not None:
            task.input_artifacts = payload.input_artifacts
        if payload.output_artifacts is not None:
            task.output_artifacts = payload.output_artifacts

        # Agent assignment
        if payload.assigned_agent_id is not None and payload.assigned_agent_id != task.assigned_agent_id:
            stmt_agent = select(Agent).where(
                Agent.id == payload.assigned_agent_id,
                Agent.enterprise_id == enterprise_id,
            )
            agent = (await self.db.execute(stmt_agent)).scalar_one_or_none()
            if not agent:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assigned agent does not exist.")
            task.assigned_agent_id = payload.assigned_agent_id
            history_notes.append(f"Assigned to {agent.name} ({agent.callsign}).")

        # Project reassignment
        if payload.project_id is not None:
            task.project_id = payload.project_id

        # Department reassignment
        if payload.department_id is not None:
            task.department_id = payload.department_id

        if history_notes:
            hist = list(task.history or [])
            hist.append({
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "from_status": task.status.value,
                "to_status": task.status.value,
                "action": "CONFIG_UPDATE",
                "note": " ".join(history_notes),
                "actor": "CEO",
            })
            task.history = hist

        task.updated_at = datetime.now(timezone.utc)
        self.db.add(task)
        await self.db.commit()

        # Broadcast task update
        await EventDispatcher.publish_event(
            db=self.db,
            enterprise_id=enterprise_id,
            event_type="TASK_UPDATED",
            entity_type="TASK",
            entity_id=task.id,
            actor_type=ActorTypeEnum.CEO,
            actor_id=user_id,
            payload={
                "task_id": str(task.id),
                "title": task.title,
                "status": task.status.value,
                "priority": task.priority.value,
                "assigned_agent_id": str(task.assigned_agent_id) if task.assigned_agent_id else None,
            },
        )

        return await self.get_task(enterprise_id, task_id, user_id)

    # ==========================================================================
    # DEPENDENCY MANAGEMENT & CIRCULAR DETECTION
    # ==========================================================================

    async def add_task_dependency(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        user_id: uuid.UUID,
        payload: TaskDependencyCreateRequest,
    ) -> TaskDetailResponse:
        """Add a prerequisite dependency with graph cycle validation and transaction safety."""
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = select(Task).where(Task.id == task_id, Task.enterprise_id == enterprise_id)
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        # Prerequisite must exist in same enterprise
        stmt_dep = select(Task).where(
            Task.id == payload.depends_on_task_id,
            Task.enterprise_id == enterprise_id,
        )
        prereq = (await self.db.execute(stmt_dep)).scalar_one_or_none()
        if not prereq:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prerequisite task does not exist in this enterprise.")

        # Check existing dependency
        stmt_exist = select(TaskDependency).where(
            TaskDependency.task_id == task_id,
            TaskDependency.depends_on_task_id == payload.depends_on_task_id,
        )
        if (await self.db.execute(stmt_exist)).scalar_one_or_none():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Dependency relationship already exists.")

        # Circular dependency detection!
        try:
            await detect_circular_dependency(self.db, task_id, payload.depends_on_task_id)
        except CircularDependencyError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

        dep_rec = TaskDependency(
            id=uuid.uuid4(),
            task_id=task_id,
            depends_on_task_id=payload.depends_on_task_id,
            dependency_type=payload.dependency_type,
        )
        self.db.add(dep_rec)
        await self.db.flush()

        # Re-evaluate task readiness
        satisfied, _, unsatisfied = await check_dependencies_satisfied(self.db, task_id)
        old_status = task.status
        if not satisfied and task.status in (TaskStatusEnum.READY, TaskStatusEnum.BACKLOG):
            task.status = TaskStatusEnum.PENDING_DEPENDENCIES

        hist = list(task.history or [])
        hist.append({
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "from_status": old_status.value,
            "to_status": task.status.value,
            "action": "DEPENDENCY_ADDED",
            "note": f"Added dependency on '{prereq.title}' [{prereq.id}].",
            "actor": "CEO",
        })
        task.history = hist
        task.updated_at = datetime.now(timezone.utc)

        await self.db.commit()

        # Broadcast dependency update
        await EventDispatcher.publish_event(
            db=self.db,
            enterprise_id=enterprise_id,
            event_type="TASK_UPDATED",
            entity_type="TASK",
            entity_id=task.id,
            actor_type=ActorTypeEnum.CEO if user_id else ActorTypeEnum.SYSTEM,
            actor_id=user_id,
            payload={
                "task_id": str(task.id),
                "title": task.title,
                "status": task.status.value,
                "priority": task.priority.value,
                "action": "DEPENDENCY_ADDED",
                "added_dependency_id": str(payload.depends_on_task_id),
            },
        )

        return await self.get_task(enterprise_id, task_id, user_id)

    async def remove_task_dependency(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        depends_on_task_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> TaskDetailResponse:
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = select(Task).where(Task.id == task_id, Task.enterprise_id == enterprise_id)
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        stmt_dep = select(TaskDependency).where(
            TaskDependency.task_id == task_id,
            TaskDependency.depends_on_task_id == depends_on_task_id,
        )
        dep = (await self.db.execute(stmt_dep)).scalar_one_or_none()
        if not dep:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dependency relationship not found.")

        await self.db.delete(dep)
        await self.db.flush()

        # Re-evaluate task readiness
        satisfied, _, _ = await check_dependencies_satisfied(self.db, task_id)
        old_status = task.status
        if satisfied and task.status == TaskStatusEnum.PENDING_DEPENDENCIES:
            task.status = TaskStatusEnum.READY

        hist = list(task.history or [])
        hist.append({
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "from_status": old_status.value,
            "to_status": task.status.value,
            "action": "DEPENDENCY_REMOVED",
            "note": f"Removed dependency on [{depends_on_task_id}].",
            "actor": "CEO",
        })
        task.history = hist
        task.updated_at = datetime.now(timezone.utc)

        await self.db.commit()

        # Broadcast dependency removal
        await EventDispatcher.publish_event(
            db=self.db,
            enterprise_id=enterprise_id,
            event_type="TASK_UPDATED",
            entity_type="TASK",
            entity_id=task.id,
            actor_type=ActorTypeEnum.CEO if user_id else ActorTypeEnum.SYSTEM,
            actor_id=user_id,
            payload={
                "task_id": str(task.id),
                "title": task.title,
                "status": task.status.value,
                "priority": task.priority.value,
                "action": "DEPENDENCY_REMOVED",
                "removed_dependency_id": str(depends_on_task_id),
            },
        )

        return await self.get_task(enterprise_id, task_id, user_id)

    # ==========================================================================
    # REVIEW, APPROVAL, & LIFECYCLE TRANSITIONS
    # ==========================================================================

    async def review_task(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        user_id: uuid.UUID,
        payload: TaskReviewRequest,
    ) -> TaskDetailResponse:
        """Handle review workflow: submitting deliverables, approving, or requesting revisions."""
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = select(Task).where(Task.id == task_id, Task.enterprise_id == enterprise_id)
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        action = payload.action.strip().lower()
        now = datetime.now(timezone.utc)
        old_status = task.status
        hist = list(task.history or [])

        if action == "submit":
            # Agent or founder submits deliverables for review
            if payload.output_artifacts:
                task.output_artifacts = payload.output_artifacts
            task.status = TaskStatusEnum.UNDER_REVIEW
            task.review_notes = payload.review_notes
            hist.append({
                "timestamp": now.isoformat(),
                "from_status": old_status.value,
                "to_status": TaskStatusEnum.UNDER_REVIEW.value,
                "action": "SUBMITTED_FOR_REVIEW",
                "note": payload.review_notes or "Deliverables submitted for founder review.",
                "actor": "CEO",
            })

        elif action == "approve":
            # Founder approves deliverables -> COMPLETED
            task.status = TaskStatusEnum.COMPLETED
            task.approved_by = "CEO"
            task.approved_at = now
            task.completed_at = now
            task.review_notes = payload.review_notes or "Deliverables approved by Founder / CEO."
            hist.append({
                "timestamp": now.isoformat(),
                "from_status": old_status.value,
                "to_status": TaskStatusEnum.COMPLETED.value,
                "action": "REVIEW_APPROVED",
                "note": task.review_notes,
                "actor": "CEO",
            })
            # Cascade: automatically advance dependent tasks whose prerequisites are now satisfied!
            await self._cascade_dependency_satisfaction(task_id, enterprise_id)

        elif action == "request_changes":
            # Revert to IN_PROGRESS with feedback notes
            task.status = TaskStatusEnum.IN_PROGRESS
            task.review_notes = payload.review_notes or "Revisions requested."
            hist.append({
                "timestamp": now.isoformat(),
                "from_status": old_status.value,
                "to_status": TaskStatusEnum.IN_PROGRESS.value,
                "action": "CHANGES_REQUESTED",
                "note": payload.review_notes,
                "actor": "CEO",
            })

        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown review action '{action}'. Valid actions: 'submit', 'approve', 'request_changes'.",
            )

        task.history = hist
        task.updated_at = now
        self.db.add(task)
        await self.db.commit()

        # Broadcast review status update
        await EventDispatcher.publish_event(
            db=self.db,
            enterprise_id=enterprise_id,
            event_type="TASK_STATUS_CHANGED",
            entity_type="TASK",
            entity_id=task.id,
            actor_type=ActorTypeEnum.CEO,
            actor_id=user_id,
            payload={
                "task_id": str(task.id),
                "title": task.title,
                "old_status": old_status.value,
                "new_status": task.status.value,
                "review_action": action,
                "assigned_agent_id": str(task.assigned_agent_id) if task.assigned_agent_id else None,
            },
        )

        return await self.get_task(enterprise_id, task_id, user_id)

    async def transition_task_status(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        user_id: uuid.UUID,
        payload: TaskStatusTransitionRequest,
    ) -> TaskDetailResponse:
        """Explicitly transition task status with dependency and approval invariants."""
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = select(Task).where(Task.id == task_id, Task.enterprise_id == enterprise_id)
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        target = payload.target_status
        old_status = task.status
        now = datetime.now(timezone.utc)

        # Invariant 1: Agent or task cannot execute if dependencies are unsatisfied!
        if target in (TaskStatusEnum.IN_PROGRESS, TaskStatusEnum.READY):
            satisfied, _, unsatisfied = await check_dependencies_satisfied(self.db, task_id)
            if not satisfied:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot transition task to '{target.value}': {unsatisfied} prerequisite blocking dependency(ies) are incomplete.",
                )

        # Invariant 2: Cannot jump directly to COMPLETED if requires_approval is True without being UNDER_REVIEW or approved
        if target == TaskStatusEnum.COMPLETED and task.requires_approval and old_status != TaskStatusEnum.UNDER_REVIEW:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Task requires founder approval before completion. Submit deliverables for review first.",
            )

        if target == TaskStatusEnum.IN_PROGRESS and not task.started_at:
            task.started_at = now
        elif target == TaskStatusEnum.COMPLETED and not task.completed_at:
            task.completed_at = now
            task.approved_by = "CEO"
            task.approved_at = now

        task.status = target
        hist = list(task.history or [])
        hist.append({
            "timestamp": now.isoformat(),
            "from_status": old_status.value,
            "to_status": target.value,
            "action": f"TRANSITION_TO_{target.value}",
            "note": payload.note or f"Status changed to {target.value}.",
            "actor": "CEO",
        })
        task.history = hist
        task.updated_at = now
        self.db.add(task)
        await self.db.commit()

        # Cascade if task was completed
        if target == TaskStatusEnum.COMPLETED:
            await self._cascade_dependency_satisfaction(task_id, enterprise_id)

        # Broadcast status transition
        await EventDispatcher.publish_event(
            db=self.db,
            enterprise_id=enterprise_id,
            event_type="TASK_STATUS_CHANGED",
            entity_type="TASK",
            entity_id=task.id,
            actor_type=ActorTypeEnum.CEO,
            actor_id=user_id,
            payload={
                "task_id": str(task.id),
                "title": task.title,
                "old_status": old_status.value,
                "new_status": target.value,
                "assigned_agent_id": str(task.assigned_agent_id) if task.assigned_agent_id else None,
            },
        )

        return await self.get_task(enterprise_id, task_id, user_id)

    async def _cascade_dependency_satisfaction(
        self,
        completed_task_id: uuid.UUID,
        enterprise_id: uuid.UUID,
    ) -> None:
        """When a task completes, automatically inspect all downstream dependent tasks.
        If all their blocking prerequisites are now satisfied, transition them from PENDING_DEPENDENCIES to READY.
        """
        stmt_deps = select(TaskDependency.task_id).where(
            TaskDependency.depends_on_task_id == completed_task_id,
            TaskDependency.dependency_type == TaskDependencyTypeEnum.BLOCKING,
        )
        dependent_ids = (await self.db.execute(stmt_deps)).scalars().all()

        now = datetime.now(timezone.utc)
        for dep_task_id in dependent_ids:
            stmt_t = select(Task).where(
                Task.id == dep_task_id,
                Task.enterprise_id == enterprise_id,
            )
            dep_task = (await self.db.execute(stmt_t)).scalar_one_or_none()
            if dep_task and dep_task.status in (TaskStatusEnum.PENDING_DEPENDENCIES, TaskStatusEnum.BACKLOG):
                satisfied, _, _ = await check_dependencies_satisfied(self.db, dep_task_id)
                if satisfied:
                    old_st = dep_task.status
                    dep_task.status = TaskStatusEnum.READY
                    hist = list(dep_task.history or [])
                    hist.append({
                        "timestamp": now.isoformat(),
                        "from_status": old_st.value,
                        "to_status": TaskStatusEnum.READY.value,
                        "action": "AUTO_UNBLOCKED",
                        "note": f"Prerequisite task '{completed_task_id}' completed. All dependencies satisfied; task advanced to READY.",
                        "actor": "SYSTEM",
                    })
                    dep_task.history = hist
                    dep_task.updated_at = now
                    self.db.add(dep_task)

        await self.db.commit()

    # ==========================================================================
    # KANBAN BOARD AGGREGATION
    # ==========================================================================

    async def get_kanban_board(
        self,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        project_id: Optional[uuid.UUID] = None,
    ) -> KanbanBoardResponse:
        """Aggregate enterprise tasks into Kanban lanes for drag-and-drop management."""
        tasks = await self.list_tasks(
            enterprise_id=enterprise_id,
            user_id=user_id,
            project_id=project_id,
            limit=200,
        )

        columns_spec = [
            (TaskStatusEnum.BACKLOG, "Backlog"),
            (TaskStatusEnum.PENDING_DEPENDENCIES, "Blocked (Dependencies)"),
            (TaskStatusEnum.READY, "Ready for Execution"),
            (TaskStatusEnum.IN_PROGRESS, "In Progress"),
            (TaskStatusEnum.UNDER_REVIEW, "Under Review"),
            (TaskStatusEnum.COMPLETED, "Completed"),
        ]

        columns: List[KanbanColumn] = []
        for status_enum, title in columns_spec:
            lane_tasks = [t for t in tasks if t.status == status_enum]
            columns.append(
                KanbanColumn(
                    status=status_enum,
                    title=title,
                    tasks=lane_tasks,
                    total_count=len(lane_tasks),
                )
            )

        return KanbanBoardResponse(
            enterprise_id=enterprise_id,
            project_id=project_id,
            columns=columns,
            total_tasks=len(tasks),
        )
