import asyncio
import json
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.infrastructure.llm.base import LLMProviderInterface
from app.infrastructure.llm.factory import get_llm_provider
from app.models import (
    ActorTypeEnum,
    Agent,
    AgentStatusEnum,
    DepartmentRole,
    Enterprise,
    Task,
    TaskDependency,
    TaskExecution,
    TaskStatusEnum,
)
from app.orchestration.checkpointer import EnterpriseCheckpointSaver
from app.orchestration.graph import build_multi_agent_workflow
from app.orchestration.state import OrchestrationState
from app.tasks.validator import check_dependencies_satisfied


class MultiAgentOrchestrationEngine:
    """Enterprise multi-agent orchestration engine utilizing LangGraph for executive supervision,
    task decomposition, hierarchical delegation, worker execution, deliverable review, and human approval."""

    def __init__(self, db: AsyncSession, llm: Optional[LLMProviderInterface] = None):
        self.db = db
        self.llm = llm or get_llm_provider()
        self.checkpointer = EnterpriseCheckpointSaver(db)

    async def _verify_enterprise_ownership(self, enterprise_id: uuid.UUID, user_id: uuid.UUID) -> Enterprise:
        stmt = select(Enterprise).where(Enterprise.id == enterprise_id, Enterprise.owner_id == user_id)
        enterprise = (await self.db.execute(stmt)).scalar_one_or_none()
        if not enterprise:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Enterprise not found or unauthorized.",
            )
        return enterprise

    async def _resolve_triad_agents(
        self,
        enterprise_id: uuid.UUID,
        task: Task,
    ) -> tuple[Agent, Agent, Agent]:
        """Resolve a compliant 3-agent triad (Manager, Researcher, Reviewer) respecting hierarchy."""
        stmt = (
            select(Agent)
            .where(
                Agent.enterprise_id == enterprise_id,
                Agent.status.notin_([AgentStatusEnum.TERMINATED, AgentStatusEnum.PAUSED]),
            )
            .options(
                selectinload(Agent.role),
                selectinload(Agent.supervisor).selectinload(Agent.role),
            )
        )
        agents = (await self.db.execute(stmt)).scalars().all()
        if len(agents) < 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No active persistent agents found in enterprise to execute workflow.",
            )

        # Separate agents by role level
        execs_and_managers: List[Agent] = []
        specialists: List[Agent] = []

        for ag in agents:
            level = (ag.role.level if ag.role else "OPERATIONAL").upper()
            if level in ("EXECUTIVE", "MANAGERIAL"):
                execs_and_managers.append(ag)
            else:
                specialists.append(ag)

        # 1. Resolve Manager
        manager: Optional[Agent] = None
        if task.assigned_agent and task.assigned_agent.supervisor:
            manager = task.assigned_agent.supervisor
        elif execs_and_managers:
            manager = execs_and_managers[0]
        else:
            manager = agents[0]

        # 2. Resolve Researcher (Worker)
        researcher: Optional[Agent] = None
        if task.assigned_agent and task.assigned_agent.id != manager.id:
            researcher = task.assigned_agent
        elif specialists:
            researcher = specialists[0]
        else:
            candidates = [a for a in agents if a.id != manager.id]
            researcher = candidates[0] if candidates else manager

        # 3. Resolve Reviewer
        reviewer: Optional[Agent] = None
        reviewer_candidates = [a for a in agents if a.id not in (manager.id, researcher.id)]
        if reviewer_candidates:
            reviewer = reviewer_candidates[0]
        else:
            # Fall back to manager or separate agent in system
            reviewer = manager

        return manager, researcher, reviewer

    async def execute_task_workflow(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        user_id: uuid.UUID,
        max_iterations: int = 3,
        timeout_seconds: int = 60,
    ) -> Dict[str, Any]:
        """Execute the full 3-agent Manager, Researcher, and Reviewer workflow on a target task."""
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        # 1. Fetch Task with Details
        stmt_task = (
            select(Task)
            .where(Task.id == task_id, Task.enterprise_id == enterprise_id)
            .options(
                selectinload(Task.department),
                selectinload(Task.project),
                selectinload(Task.assigned_agent).selectinload(Agent.role),
                selectinload(Task.assigned_agent).selectinload(Agent.supervisor),
            )
        )
        task = (await self.db.execute(stmt_task)).scalar_one_or_none()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        # 2. Dependency Invariant Validation
        satisfied, blocking_cnt, unmet_cnt = await check_dependencies_satisfied(self.db, task_id)
        if not satisfied:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot execute workflow: Task has {unmet_cnt} unmet prerequisite blocking dependencies.",
            )

        if task.status == TaskStatusEnum.COMPLETED:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Task is already marked COMPLETED.",
            )

        # 3. Resolve 3-Agent Triad (Manager, Researcher, Reviewer)
        manager, researcher, reviewer = await self._resolve_triad_agents(enterprise_id, task)

        # Update task status to IN_PROGRESS
        now = datetime.now(timezone.utc)
        task.status = TaskStatusEnum.IN_PROGRESS
        if not task.started_at:
            task.started_at = now

        thread_id = f"task_{task.id.hex}_{int(now.timestamp())}"

        # 4. Create TaskExecution Record
        run_count_stmt = select(TaskExecution).where(TaskExecution.task_id == task_id)
        existing_runs = (await self.db.execute(run_count_stmt)).scalars().all()
        run_number = len(existing_runs) + 1

        execution_record = TaskExecution(
            id=uuid.uuid4(),
            task_id=task_id,
            agent_id=researcher.id,
            run_number=run_number,
            status=TaskStatusEnum.IN_PROGRESS,
            langgraph_thread_id=thread_id,
            started_at=now,
        )
        self.db.add(execution_record)

        hist = list(task.history or [])
        hist.append({
            "timestamp": now.isoformat(),
            "from_status": task.status.value,
            "to_status": TaskStatusEnum.IN_PROGRESS.value,
            "action": "LANGGRAPH_WORKFLOW_TRIGGERED",
            "note": f"Multi-agent workflow launched with Manager: {manager.callsign}, Researcher: {researcher.callsign}, Reviewer: {reviewer.callsign}.",
            "actor": "CEO",
        })
        task.history = hist
        await self.db.commit()

        # 5. Build Initial LangGraph State
        initial_state: OrchestrationState = {
            "task_id": str(task_id),
            "enterprise_id": str(enterprise_id),
            "thread_id": thread_id,
            "iteration": 1,
            "max_iterations": max_iterations,
            "manager_agent_id": str(manager.id),
            "manager_name": manager.name,
            "manager_callsign": manager.callsign,
            "researcher_agent_id": str(researcher.id),
            "researcher_name": researcher.name,
            "researcher_callsign": researcher.callsign,
            "reviewer_agent_id": str(reviewer.id),
            "reviewer_name": reviewer.name,
            "reviewer_callsign": reviewer.callsign,
            "task_title": task.title,
            "task_description": task.description,
            "task_priority": task.priority.value,
            "requires_human_approval": bool(task.requires_approval),
            "input_artifacts": dict(task.input_artifacts or {}),
            "manager_plan": {},
            "research_findings": {},
            "tool_calls": [],
            "review_verdict": "APPROVED",
            "review_feedback": {},
            "final_deliverables": {},
            "human_approval_required": bool(task.requires_approval),
            "human_decision": None,
            "human_notes": None,
            "current_node": "START",
            "status": "IN_PROGRESS",
            "error": None,
            "audit_trail": [{
                "timestamp": now.isoformat(),
                "node": "START",
                "action": "INITIALIZED",
                "summary": f"Orchestration thread {thread_id} initialized for '{task.title}'.",
            }],
        }

        # 6. Execute LangGraph Compiled Graph with Timeout
        graph = build_multi_agent_workflow(db=self.db, llm=self.llm)
        start_mono = time.time()

        try:
            final_state = await asyncio.wait_for(
                graph.ainvoke(initial_state),
                timeout=timeout_seconds,
            )
            duration_ms = int((time.time() - start_mono) * 1000)

            # Update Execution Record
            execution_record.execution_duration_ms = duration_ms
            execution_record.finished_at = datetime.now(timezone.utc)
            execution_record.status = (
                TaskStatusEnum.COMPLETED if final_state.get("status") == "COMPLETED" else TaskStatusEnum.UNDER_REVIEW
            )
            await self.db.commit()

            return final_state

        except asyncio.TimeoutError:
            duration_ms = int((time.time() - start_mono) * 1000)
            execution_record.execution_duration_ms = duration_ms
            execution_record.finished_at = datetime.now(timezone.utc)
            execution_record.error_message = f"Execution timed out after {timeout_seconds} seconds."
            execution_record.status = TaskStatusEnum.FAILED

            task.status = TaskStatusEnum.BLOCKED
            task.error_details = {"error": "TimeoutError", "message": f"Execution timed out after {timeout_seconds}s."}
            await self.db.commit()

            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail=f"Multi-agent workflow exceeded timeout limit of {timeout_seconds} seconds.",
            )

        except Exception as exc:
            duration_ms = int((time.time() - start_mono) * 1000)
            execution_record.execution_duration_ms = duration_ms
            execution_record.finished_at = datetime.now(timezone.utc)
            execution_record.error_message = str(exc)
            execution_record.status = TaskStatusEnum.FAILED
            await self.db.commit()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Workflow execution failure: {str(exc)}",
            )

    async def resume_workflow(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        user_id: uuid.UUID,
        action: str,
        feedback_notes: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Resume a paused workflow awaiting human founder decision."""
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = select(Task).where(Task.id == task_id, Task.enterprise_id == enterprise_id)
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        # Load latest checkpoint
        chk = await self.checkpointer.get_latest_task_checkpoint(task_id)
        if not chk:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No saved workflow checkpoint found for this task to resume.",
            )

        state: OrchestrationState = chk["state_blob"]
        now = datetime.now(timezone.utc)

        if action.lower() == "approve":
            task.status = TaskStatusEnum.COMPLETED
            task.approved_by = "CEO"
            task.approved_at = now
            task.review_notes = feedback_notes or "Approved by founder CEO."

            hist = list(task.history or [])
            hist.append({
                "timestamp": now.isoformat(),
                "from_status": TaskStatusEnum.UNDER_REVIEW.value,
                "to_status": TaskStatusEnum.COMPLETED.value,
                "action": "APPROVED_BY_FOUNDER",
                "note": task.review_notes,
                "actor": "CEO",
            })
            task.history = hist

            # Cascade unblocking
            stmt_dep = select(TaskDependency).where(TaskDependency.depends_on_task_id == task_id).options(selectinload(TaskDependency.task))
            dependents = (await self.db.execute(stmt_dep)).scalars().all()
            for dep in dependents:
                dependent_task = dep.task
                if dependent_task.status == TaskStatusEnum.PENDING_DEPENDENCIES:
                    satisfied, _, _ = await check_dependencies_satisfied(self.db, dependent_task.id)
                    if satisfied:
                        dependent_task.status = TaskStatusEnum.READY

            state["status"] = "COMPLETED"
            state["human_decision"] = "APPROVED"
            state["human_notes"] = feedback_notes
            state["audit_trail"].append({
                "timestamp": now.isoformat(),
                "node": "human_decision",
                "action": "FOUNDER_APPROVED",
                "summary": "Founder CEO approved deliverables.",
            })

            await self.db.commit()
            return state

        elif action.lower() == "request_changes":
            # Resume workflow from researcher with revision feedback
            task.status = TaskStatusEnum.IN_PROGRESS
            task.review_notes = feedback_notes or "Revisions requested by founder CEO."

            state["status"] = "IN_PROGRESS"
            state["review_verdict"] = "NEEDS_REVISION"
            state["review_feedback"] = {
                "score": 60,
                "notes": feedback_notes or "Revisions requested by founder.",
                "deficiencies": [feedback_notes] if feedback_notes else ["Improve deliverables per CEO feedback."],
            }
            state["audit_trail"].append({
                "timestamp": now.isoformat(),
                "node": "human_decision",
                "action": "FOUNDER_REQUESTED_CHANGES",
                "summary": f"Founder CEO requested revisions: {feedback_notes}",
            })

            # Re-run workflow from researcher
            graph = build_multi_agent_workflow(db=self.db, llm=self.llm)
            resumed_state = await graph.ainvoke(state)
            await self.db.commit()
            return resumed_state

        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Action must be 'approve' or 'request_changes'.",
            )

    async def get_workflow_status(
        self,
        enterprise_id: uuid.UUID,
        task_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> Dict[str, Any]:
        """Fetch latest workflow checkpoint, audit trail, decisions, and tool calls for a task."""
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        chk = await self.checkpointer.get_latest_task_checkpoint(task_id)
        if not chk:
            return {
                "task_id": str(task_id),
                "has_workflow": False,
                "status": "NOT_STARTED",
                "audit_trail": [],
                "tool_calls": [],
            }

        state: OrchestrationState = chk["state_blob"]
        return {
            "task_id": str(task_id),
            "has_workflow": True,
            "status": state.get("status", "IN_PROGRESS"),
            "current_node": state.get("current_node"),
            "iteration": state.get("iteration", 1),
            "manager_name": state.get("manager_name"),
            "researcher_name": state.get("researcher_name"),
            "reviewer_name": state.get("reviewer_name"),
            "review_verdict": state.get("review_verdict"),
            "manager_plan": state.get("manager_plan", {}),
            "research_findings": state.get("research_findings", {}),
            "tool_calls": state.get("tool_calls", []),
            "final_deliverables": state.get("final_deliverables", {}),
            "audit_trail": state.get("audit_trail", []),
            "checkpoint_id": chk.get("checkpoint_id"),
            "saved_at": chk.get("created_at"),
        }
