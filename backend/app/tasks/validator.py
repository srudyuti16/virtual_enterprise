import uuid
from typing import Set, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Task, TaskDependency, TaskDependencyTypeEnum, TaskStatusEnum


class CircularDependencyError(Exception):
    """Raised when adding a task dependency would form a circular cycle."""
    pass


async def detect_circular_dependency(
    db: AsyncSession,
    task_id: uuid.UUID,
    candidate_depends_on_id: uuid.UUID,
) -> None:
    """Detect whether task_id -> candidate_depends_on_id creates a circular cycle.
    
    A cycle exists if candidate_depends_on_id directly or transitively depends on task_id.
    Uses Depth-First Search traversal through prerequisite dependencies.
    """
    if task_id == candidate_depends_on_id:
        raise CircularDependencyError("A task cannot depend on itself.")

    visited: Set[uuid.UUID] = set()
    queue = [candidate_depends_on_id]

    while queue:
        curr_id = queue.pop(0)
        if curr_id in visited:
            continue
        visited.add(curr_id)

        # If we reach task_id, a path exists from candidate_depends_on_id to task_id!
        if curr_id == task_id:
            raise CircularDependencyError(
                f"Circular dependency detected: Task '{task_id}' is already a prerequisite for task '{candidate_depends_on_id}'."
            )

        # Fetch all tasks that curr_id depends on
        stmt = select(TaskDependency.depends_on_task_id).where(
            TaskDependency.task_id == curr_id
        )
        result = await db.execute(stmt)
        prereq_ids = result.scalars().all()
        for p_id in prereq_ids:
            if p_id not in visited:
                queue.append(p_id)


async def check_dependencies_satisfied(
    db: AsyncSession,
    task_id: uuid.UUID,
) -> Tuple[bool, int, int]:
    """Check whether all BLOCKING dependencies for a given task are COMPLETED.
    
    Returns:
        (is_satisfied: bool, total_blocking: int, unsatisfied_blocking: int)
    """
    stmt = (
        select(Task.status)
        .join(TaskDependency, TaskDependency.depends_on_task_id == Task.id)
        .where(
            TaskDependency.task_id == task_id,
            TaskDependency.dependency_type == TaskDependencyTypeEnum.BLOCKING,
        )
    )
    result = await db.execute(stmt)
    statuses = result.scalars().all()

    total_blocking = len(statuses)
    if total_blocking == 0:
        return True, 0, 0

    unsatisfied = sum(1 for s in statuses if s != TaskStatusEnum.COMPLETED)
    return unsatisfied == 0, total_blocking, unsatisfied
