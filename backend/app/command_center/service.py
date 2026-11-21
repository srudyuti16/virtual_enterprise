import json
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy import and_, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.command_center.schemas import (
    ActivityFeedItem,
    ApprovalDecisionRequest,
    BusinessHealthMetric,
    DepartmentPerformanceMetric,
    DepartmentWorkforceMetric,
    ExecutiveActionType,
    ExecutiveOverviewResponse,
    HealthStatusEnum,
    OperationalStateEnum,
    PendingApprovalItem,
    ProjectProgressMetric,
    StructuredExecutiveAction,
    WorkforceStatistics,
)
from app.infrastructure.llm.base import LLMProviderInterface
from app.models import (
    ActorTypeEnum,
    Agent,
    AgentMessage,
    AgentStatusEnum,
    ApprovalStatusEnum,
    AuditLog,
    Department,
    Enterprise,
    GovernanceApproval,
    Project,
    Task,
    TaskPriorityEnum,
    TaskStatusEnum,
)
from app.realtime.service import EventDispatcher


class CEOCommandCenterService:
    @staticmethod
    async def verify_enterprise_ownership(
        db: AsyncSession, enterprise_id: uuid.UUID, user_id: uuid.UUID
    ) -> Enterprise:
        stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
        enterprise = (await db.execute(stmt)).scalar_one_or_none()
        if not enterprise:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Enterprise not found."
            )
        if enterprise.owner_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access forbidden: You do not own this enterprise.",
            )
        return enterprise

    @classmethod
    async def get_executive_overview(
        cls, db: AsyncSession, enterprise_id: uuid.UUID, user_id: uuid.UUID
    ) -> ExecutiveOverviewResponse:
        """Aggregate authentic real-time metrics across health, workforce, projects, departments, and activity."""
        enterprise = await cls.verify_enterprise_ownership(db, enterprise_id, user_id)

        # 1. Fetch real tasks
        tasks_stmt = select(Task).where(Task.enterprise_id == enterprise_id)
        tasks_res = await db.execute(tasks_stmt)
        tasks = tasks_res.scalars().all()

        tasks_total = len(tasks)
        tasks_completed = sum(1 for t in tasks if t.status == TaskStatusEnum.COMPLETED)
        tasks_in_progress = sum(1 for t in tasks if t.status == TaskStatusEnum.IN_PROGRESS)
        tasks_blocked = sum(1 for t in tasks if t.status == TaskStatusEnum.PENDING_DEPENDENCIES)
        tasks_under_review = sum(1 for t in tasks if t.status == TaskStatusEnum.UNDER_REVIEW)

        task_completion_rate = (
            round((tasks_completed / tasks_total) * 100, 1) if tasks_total > 0 else 100.0
        )

        # 2. Fetch real projects
        projects_stmt = (
            select(Project)
            .where(Project.enterprise_id == enterprise_id)
            .options(selectinload(Project.tasks))
        )
        projects_res = await db.execute(projects_stmt)
        projects = projects_res.scalars().all()

        budget_allocated_total = 0.0
        budget_spent_total = 0.0
        project_metrics: List[ProjectProgressMetric] = []

        for p in projects:
            p_tasks = p.tasks or []
            p_total = len(p_tasks)
            p_completed = sum(1 for t in p_tasks if t.status == TaskStatusEnum.COMPLETED)
            p_in_prog = sum(1 for t in p_tasks if t.status == TaskStatusEnum.IN_PROGRESS)
            p_rate = round((p_completed / p_total * 100), 1) if p_total > 0 else 0.0

            alloc = float(p.budget_allocated or 0.0)
            spent = float(p.budget_spent or 0.0)
            budget_allocated_total += alloc
            budget_spent_total += spent

            project_metrics.append(
                ProjectProgressMetric(
                    id=p.id,
                    name=p.name,
                    status=str(p.status.value if hasattr(p.status, "value") else p.status),
                    completion_percentage=p_rate,
                    tasks_total=p_total,
                    tasks_completed=p_completed,
                    tasks_in_progress=p_in_prog,
                    budget_allocated=alloc,
                    budget_spent=spent,
                    target_deadline=p.target_deadline,
                )
            )

        budget_utilization_rate = (
            round((budget_spent_total / budget_allocated_total) * 100, 1)
            if budget_allocated_total > 0
            else 0.0
        )

        # 3. Fetch real agents with department & role
        agents_stmt = (
            select(Agent)
            .where(Agent.enterprise_id == enterprise_id)
            .options(selectinload(Agent.department), selectinload(Agent.role))
        )
        agents_res = await db.execute(agents_stmt)
        agents = agents_res.scalars().all()

        total_agents = len(agents)
        by_status_counts: Dict[str, int] = {}
        by_level_counts: Dict[str, int] = {}
        dept_agent_map: Dict[uuid.UUID, List[Agent]] = {}

        active_statuses = {
            AgentStatusEnum.IDLE,
            AgentStatusEnum.QUEUED,
            AgentStatusEnum.REASONING,
            AgentStatusEnum.EXECUTING_TOOL,
            AgentStatusEnum.AWAITING_APPROVAL,
        }

        active_agents = 0
        paused_agents = 0
        failed_agents = 0

        for a in agents:
            st = str(a.status.value if hasattr(a.status, "value") else a.status)
            by_status_counts[st] = by_status_counts.get(st, 0) + 1

            if a.status in active_statuses:
                active_agents += 1
            elif a.status == AgentStatusEnum.PAUSED:
                paused_agents += 1
            elif a.status == AgentStatusEnum.FAILED:
                failed_agents += 1

            lvl = a.role.level if a.role else "OPERATIONAL"
            by_level_counts[lvl] = by_level_counts.get(lvl, 0) + 1

            dept_agent_map.setdefault(a.department_id, []).append(a)

        # 4. Fetch departments & compute department performance
        depts_stmt = select(Department).where(Department.enterprise_id == enterprise_id)
        depts_res = await db.execute(depts_stmt)
        departments = depts_res.scalars().all()

        dept_workforce: List[DepartmentWorkforceMetric] = []
        dept_performance: List[DepartmentPerformanceMetric] = []

        for d in departments:
            d_agents = dept_agent_map.get(d.id, [])
            d_agent_status_map: Dict[str, int] = {}
            for da in d_agents:
                st = str(da.status.value if hasattr(da.status, "value") else da.status)
                d_agent_status_map[st] = d_agent_status_map.get(st, 0) + 1

            dept_workforce.append(
                DepartmentWorkforceMetric(
                    department_id=d.id,
                    department_code=d.code,
                    department_name=d.name,
                    agents_count=len(d_agents),
                    by_status=d_agent_status_map,
                )
            )

            # Department tasks
            d_tasks = [t for t in tasks if t.department_id == d.id]
            d_total = len(d_tasks)
            d_comp = sum(1 for t in d_tasks if t.status == TaskStatusEnum.COMPLETED)
            d_in_prog = sum(1 for t in d_tasks if t.status == TaskStatusEnum.IN_PROGRESS)
            d_block = sum(1 for t in d_tasks if t.status == TaskStatusEnum.PENDING_DEPENDENCIES)
            d_rate = round((d_comp / d_total * 100), 1) if d_total > 0 else 0.0

            dept_performance.append(
                DepartmentPerformanceMetric(
                    id=d.id,
                    code=d.code,
                    name=d.name,
                    agents_count=len(d_agents),
                    tasks_total=d_total,
                    tasks_completed=d_comp,
                    tasks_in_progress=d_in_prog,
                    tasks_blocked=d_block,
                    completion_rate=d_rate,
                )
            )

        # 5. Business Health Calculation (No fabrication)
        if tasks_total == 0:
            overall_score = 100.0 if total_agents > 0 else 85.0
        else:
            task_comp_weight = task_completion_rate * 0.40
            unblocked_weight = (((tasks_total - tasks_blocked) / tasks_total) * 100) * 0.30
            readiness_ratio = (
                (active_agents + (0.5 * paused_agents)) / max(total_agents, 1)
                if total_agents > 0
                else 1.0
            )
            readiness_weight = (readiness_ratio * 100) * 0.30
            overall_score = round(task_comp_weight + unblocked_weight + readiness_weight, 1)

        if overall_score >= 85.0:
            health_status = HealthStatusEnum.EXCELLENT
        elif overall_score >= 65.0:
            health_status = HealthStatusEnum.HEALTHY
        elif overall_score >= 40.0:
            health_status = HealthStatusEnum.NEEDS_ATTENTION
        else:
            health_status = HealthStatusEnum.CRITICAL

        settings_dict = enterprise.settings or {}
        is_paused = bool(settings_dict.get("is_paused", False)) or (
            total_agents > 0 and active_agents == 0 and paused_agents > 0
        )
        operational_state = (
            OperationalStateEnum.PAUSED_BY_FOUNDER if is_paused else OperationalStateEnum.ACTIVE
        )

        # 6. Pending approvals count
        pending_tasks_count = tasks_under_review
        gov_stmt = select(func.count(GovernanceApproval.id)).where(
            and_(
                GovernanceApproval.enterprise_id == enterprise_id,
                GovernanceApproval.status == ApprovalStatusEnum.PENDING,
            )
        )
        pending_gov_count = (await db.execute(gov_stmt)).scalar() or 0
        total_pending_approvals = pending_tasks_count + pending_gov_count

        # 7. Real Activity Feed Aggregation
        activity_items = await cls._aggregate_activity_feed(db, enterprise_id, tasks, agents)

        return ExecutiveOverviewResponse(
            enterprise_id=enterprise.id,
            enterprise_name=enterprise.name,
            stage=enterprise.stage,
            business_health=BusinessHealthMetric(
                overall_score=overall_score,
                health_status=health_status,
                system_operational_state=operational_state,
                task_completion_rate=task_completion_rate,
                tasks_total=tasks_total,
                tasks_completed=tasks_completed,
                tasks_in_progress=tasks_in_progress,
                tasks_blocked=tasks_blocked,
                tasks_under_review=tasks_under_review,
                budget_allocated=budget_allocated_total,
                budget_spent=budget_spent_total,
                budget_utilization_rate=budget_utilization_rate,
                active_agents_count=active_agents,
                total_agents_count=total_agents,
            ),
            workforce_statistics=WorkforceStatistics(
                total_agents=total_agents,
                active_agents=active_agents,
                paused_agents=paused_agents,
                failed_agents=failed_agents,
                by_department=dept_workforce,
                by_level=by_level_counts,
                by_status=by_status_counts,
            ),
            project_progress=project_metrics,
            department_performance=dept_performance,
            pending_approvals_count=total_pending_approvals,
            recent_activity=activity_items,
        )

    @classmethod
    async def _aggregate_activity_feed(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
        tasks: List[Task],
        agents: List[Agent],
    ) -> List[ActivityFeedItem]:
        """Synthesize actual activity feed from real AuditLog, Task history, Agent state changes, and Messages."""
        feed: List[ActivityFeedItem] = []

        # 1. Audit Logs
        audit_stmt = (
            select(AuditLog)
            .where(AuditLog.enterprise_id == enterprise_id)
            .order_by(desc(AuditLog.created_at))
            .limit(15)
        )
        audit_res = await db.execute(audit_stmt)
        for al in audit_res.scalars().all():
            feed.append(
                ActivityFeedItem(
                    id=f"audit_{al.id}",
                    source_type="AUDIT",
                    actor_type=str(al.actor_type.value if hasattr(al.actor_type, "value") else al.actor_type),
                    actor_name="Founder" if al.actor_type == ActorTypeEnum.CEO else "Agent",
                    action=al.action,
                    description=f"{al.entity_type} {al.action}",
                    entity_type=al.entity_type,
                    entity_id=str(al.entity_id),
                    timestamp=al.created_at,
                    metadata=al.after_state or {},
                )
            )

        # 2. Task History Events
        for t in tasks:
            for h in t.history or []:
                ts_str = h.get("timestamp")
                if ts_str:
                    try:
                        ts = datetime.fromisoformat(ts_str)
                    except Exception:
                        ts = datetime.now(timezone.utc)
                    feed.append(
                        ActivityFeedItem(
                            id=f"task_{t.id}_{ts.timestamp()}",
                            source_type="TASK_EVENT",
                            actor_type=h.get("actor", "AGENT"),
                            actor_name=h.get("actor", "Agent"),
                            action=h.get("action", "TASK_ACTION"),
                            description=f"Task '{t.title}': {h.get('note', h.get('action'))}",
                            entity_type="Task",
                            entity_id=str(t.id),
                            timestamp=ts,
                            metadata={"task_title": t.title, "priority": str(t.priority.value)},
                        )
                    )

        # 3. Agent Lifecycle History
        for a in agents:
            for sh in a.lifecycle_history or []:
                ts_str = sh.get("timestamp")
                if ts_str:
                    try:
                        ts = datetime.fromisoformat(ts_str)
                    except Exception:
                        ts = datetime.now(timezone.utc)
                    feed.append(
                        ActivityFeedItem(
                            id=f"agent_{a.id}_{ts.timestamp()}",
                            source_type="AGENT_LIFECYCLE",
                            actor_type="AGENT",
                            actor_name=f"{a.name} ({a.callsign})",
                            action=f"TRANSITION_{sh.get('to_status')}",
                            description=f"Agent '{a.name}' shifted {sh.get('from_status')} -> {sh.get('to_status')}: {sh.get('reason', '')}",
                            entity_type="Agent",
                            entity_id=str(a.id),
                            timestamp=ts,
                            metadata={"callsign": a.callsign},
                        )
                    )

        def _ensure_utc(dt: datetime) -> datetime:
            return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt

        # Sort descending by timestamp
        feed.sort(key=lambda x: _ensure_utc(x.timestamp), reverse=True)
        return feed[:25]

    @classmethod
    async def get_pending_approvals(
        cls, db: AsyncSession, enterprise_id: uuid.UUID, user_id: uuid.UUID
    ) -> List[PendingApprovalItem]:
        """Fetch all actionable pending approvals requiring executive CEO decision."""
        await cls.verify_enterprise_ownership(db, enterprise_id, user_id)
        items: List[PendingApprovalItem] = []

        # 1. Tasks requiring approval in UNDER_REVIEW
        tasks_stmt = (
            select(Task)
            .where(
                and_(
                    Task.enterprise_id == enterprise_id,
                    Task.status == TaskStatusEnum.UNDER_REVIEW,
                )
            )
            .options(selectinload(Task.assigned_agent), selectinload(Task.project))
        )
        tasks_res = await db.execute(tasks_stmt)
        for t in tasks_res.scalars().all():
            agent_name = t.assigned_agent.name if t.assigned_agent else "Autonomous Specialist"
            items.append(
                PendingApprovalItem(
                    id=str(t.id),
                    approval_type="TASK_DELIVERABLE_REVIEW",
                    title=f"Review Deliverable: {t.title}",
                    description=t.review_notes or t.description or "Task completed and awaiting CEO sign-off.",
                    priority=str(t.priority.value),
                    requested_by=agent_name,
                    agent_id=t.assigned_agent_id,
                    task_id=t.id,
                    proposed_payload=t.output_artifacts or t.deliverables or {},
                    created_at=t.updated_at,
                )
            )

        # 2. Governance Approvals (e.g. Budget Thresholds)
        gov_stmt = (
            select(GovernanceApproval)
            .where(
                and_(
                    GovernanceApproval.enterprise_id == enterprise_id,
                    GovernanceApproval.status == ApprovalStatusEnum.PENDING,
                )
            )
            .options(selectinload(GovernanceApproval.agent))
        )
        gov_res = await db.execute(gov_stmt)
        for g in gov_res.scalars().all():
            agent_name = g.agent.name if g.agent else "Agent"
            items.append(
                PendingApprovalItem(
                    id=str(g.id),
                    approval_type="AUTONOMOUS_SPEND",
                    title=f"Governance Request: {g.action_type}",
                    description=g.action_description,
                    priority="HIGH",
                    requested_by=agent_name,
                    agent_id=g.agent_id,
                    task_id=None,
                    proposed_payload=g.proposed_payload,
                    created_at=g.created_at,
                )
            )

        items.sort(key=lambda x: x.created_at, reverse=True)
        return items

    @classmethod
    async def decide_approval(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        approval_id: str,
        req: ApprovalDecisionRequest,
    ) -> Dict[str, Any]:
        """Apply founder CEO decision (APPROVE, REJECT, MODIFY) on pending deliverable or governance action."""
        await cls.verify_enterprise_ownership(db, enterprise_id, user_id)
        now = datetime.now(timezone.utc)

        # Check if approval_id matches a Task
        task_uuid: Optional[uuid.UUID] = None
        try:
            task_uuid = uuid.UUID(approval_id)
        except ValueError:
            pass

        if task_uuid:
            task_stmt = select(Task).where(
                and_(Task.id == task_uuid, Task.enterprise_id == enterprise_id)
            )
            task = (await db.execute(task_stmt)).scalar_one_or_none()
            if task:
                hist = list(task.history or [])
                if req.decision == "APPROVE":
                    task.status = TaskStatusEnum.COMPLETED
                    task.approved_by = "CEO"
                    task.approved_at = now
                    hist.append({
                        "timestamp": now.isoformat(),
                        "from_status": TaskStatusEnum.UNDER_REVIEW.value,
                        "to_status": TaskStatusEnum.COMPLETED.value,
                        "action": "APPROVED_BY_CEO",
                        "note": req.comment or "Deliverables approved by Founder CEO.",
                        "actor": "CEO",
                    })
                elif req.decision == "REJECT":
                    task.status = TaskStatusEnum.IN_PROGRESS
                    hist.append({
                        "timestamp": now.isoformat(),
                        "from_status": TaskStatusEnum.UNDER_REVIEW.value,
                        "to_status": TaskStatusEnum.IN_PROGRESS.value,
                        "action": "REJECTED_BY_CEO",
                        "note": req.comment or "Revisions requested by Founder CEO.",
                        "actor": "CEO",
                    })
                elif req.decision == "MODIFY":
                    if req.modified_payload:
                        task.output_artifacts = req.modified_payload
                    task.status = TaskStatusEnum.COMPLETED
                    task.approved_by = "CEO"
                    task.approved_at = now
                    hist.append({
                        "timestamp": now.isoformat(),
                        "from_status": TaskStatusEnum.UNDER_REVIEW.value,
                        "to_status": TaskStatusEnum.COMPLETED.value,
                        "action": "MODIFIED_AND_APPROVED_BY_CEO",
                        "note": req.comment or "Payload modified and approved by Founder CEO.",
                        "actor": "CEO",
                    })

                task.history = hist
                await db.commit()

                # Broadcast approval decision
                await EventDispatcher.publish_event(
                    db=db,
                    enterprise_id=enterprise_id,
                    event_type="APPROVAL_DECIDED",
                    entity_type="APPROVAL",
                    entity_id=task_uuid,
                    actor_type=ActorTypeEnum.CEO,
                    actor_id=user_id,
                    payload={
                        "approval_id": approval_id,
                        "decision": req.decision,
                        "comment": req.comment,
                        "target": "TASK",
                        "status": task.status.value,
                    },
                )

                return {
                    "approval_id": approval_id,
                    "target": "TASK",
                    "decision": req.decision,
                    "status": task.status.value,
                }

        # Check GovernanceApproval table
        gov_stmt = select(GovernanceApproval).where(
            and_(
                GovernanceApproval.id == task_uuid,
                GovernanceApproval.enterprise_id == enterprise_id,
            )
        )
        gov = (await db.execute(gov_stmt)).scalar_one_or_none()
        if not gov:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Approval target not found."
            )

        if req.decision == "APPROVE":
            gov.status = ApprovalStatusEnum.APPROVED
        elif req.decision == "REJECT":
            gov.status = ApprovalStatusEnum.REJECTED
        elif req.decision == "MODIFY":
            gov.status = ApprovalStatusEnum.MODIFIED
            gov.modified_payload = req.modified_payload

        gov.ceo_comment = req.comment
        gov.decided_at = now
        await db.commit()

        # Broadcast governance approval decision
        await EventDispatcher.publish_event(
            db=db,
            enterprise_id=enterprise_id,
            event_type="APPROVAL_DECIDED",
            entity_type="APPROVAL",
            entity_id=task_uuid,
            actor_type=ActorTypeEnum.CEO,
            actor_id=user_id,
            payload={
                "approval_id": approval_id,
                "decision": req.decision,
                "comment": req.comment,
                "target": "GOVERNANCE",
                "status": gov.status.value,
            },
        )

        return {
            "approval_id": approval_id,
            "target": "GOVERNANCE",
            "decision": req.decision,
            "status": gov.status.value,
        }

    @classmethod
    async def toggle_company_pause(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        pause: bool,
        reason: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Company-wide pause/resume control: halts or resumes all autonomous agent operations instantly."""
        enterprise = await cls.verify_enterprise_ownership(db, enterprise_id, user_id)
        now = datetime.now(timezone.utc)

        # Update enterprise setting
        current_settings = dict(enterprise.settings or {})
        current_settings["is_paused"] = pause
        enterprise.settings = current_settings

        # Load all agents
        agents_stmt = select(Agent).where(Agent.enterprise_id == enterprise_id)
        agents_res = await db.execute(agents_stmt)
        agents = agents_res.scalars().all()

        modified_agents = 0
        target_status = AgentStatusEnum.PAUSED if pause else AgentStatusEnum.IDLE

        for a in agents:
            if a.status == AgentStatusEnum.TERMINATED:
                continue

            if pause:
                if a.status != AgentStatusEnum.PAUSED:
                    prev = a.status.value
                    a.status = AgentStatusEnum.PAUSED
                    hist = list(a.lifecycle_history or [])
                    hist.append({
                        "timestamp": now.isoformat(),
                        "from_status": prev,
                        "to_status": AgentStatusEnum.PAUSED.value,
                        "reason": reason or "Company-wide executive pause invoked by Founder CEO.",
                        "actor_type": "CEO",
                        "actor_id": str(user_id),
                    })
                    a.lifecycle_history = hist
                    modified_agents += 1
            else:
                if a.status == AgentStatusEnum.PAUSED:
                    a.status = AgentStatusEnum.IDLE
                    hist = list(a.lifecycle_history or [])
                    hist.append({
                        "timestamp": now.isoformat(),
                        "from_status": AgentStatusEnum.PAUSED.value,
                        "to_status": AgentStatusEnum.IDLE.value,
                        "reason": reason or "Company-wide operations resumed by Founder CEO.",
                        "actor_type": "CEO",
                        "actor_id": str(user_id),
                    })
                    a.lifecycle_history = hist
                    modified_agents += 1

        # Audit log
        action_name = "COMPANY_PAUSED_BY_FOUNDER" if pause else "COMPANY_RESUMED_BY_FOUNDER"
        audit = AuditLog(
            enterprise_id=enterprise_id,
            actor_type=ActorTypeEnum.CEO,
            actor_id=user_id,
            entity_type="Enterprise",
            entity_id=enterprise_id,
            action=action_name,
            before_state={"was_paused": not pause},
            after_state={"is_paused": pause, "reason": reason, "agents_affected": modified_agents},
        )
        db.add(audit)
        await db.commit()

        # Broadcast company pause / resume event
        event_name = "ENTERPRISE_PAUSED" if pause else "ENTERPRISE_RESUMED"
        await EventDispatcher.publish_event(
            db=db,
            enterprise_id=enterprise_id,
            event_type=event_name,
            entity_type="ENTERPRISE",
            entity_id=enterprise_id,
            actor_type=ActorTypeEnum.CEO,
            actor_id=user_id,
            payload={
                "is_paused": pause,
                "operational_state": "PAUSED_BY_FOUNDER" if pause else "ACTIVE",
                "agents_affected": modified_agents,
                "reason": reason,
            },
        )

        return {
            "enterprise_id": str(enterprise_id),
            "is_paused": pause,
            "operational_state": "PAUSED_BY_FOUNDER" if pause else "ACTIVE",
            "agents_affected": modified_agents,
            "timestamp": now.isoformat(),
        }

    @classmethod
    async def parse_command_bar_instruction(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        instruction: str,
        llm: LLMProviderInterface,
    ) -> StructuredExecutiveAction:
        """Translate natural-language founder instructions into structured actions and validate permissions."""
        enterprise = await cls.verify_enterprise_ownership(db, enterprise_id, user_id)
        clean_text = instruction.strip().lower()

        # Deterministic fast path for universal executive operations
        if re.search(r"\b(pause\s+(company|all|operations|enterprise|workforce))\b", clean_text):
            return StructuredExecutiveAction(
                action_type=ExecutiveActionType.PAUSE_ENTERPRISE,
                parameters={"reason": "Emergency operational halt"},
                explanation="Pause all active AI employees and halt autonomous executions across the enterprise.",
                requires_confirmation=True,
            )

        if re.search(r"\b(resume\s+(company|all|operations|enterprise|workforce))\b", clean_text):
            return StructuredExecutiveAction(
                action_type=ExecutiveActionType.RESUME_ENTERPRISE,
                parameters={},
                explanation="Resume operations and transition paused agents back to active IDLE status.",
                requires_confirmation=False,
            )

        if re.search(r"\b(show|query|get)\s+(metrics|health|status|overview|kpis)\b", clean_text):
            return StructuredExecutiveAction(
                action_type=ExecutiveActionType.QUERY_METRICS,
                parameters={},
                explanation="Retrieve live real-time executive dashboard metrics and business health status.",
                requires_confirmation=False,
            )

        # Context-aware LLM parsing for custom commands
        prompt = f"""You are the Executive Operating System Parser for {enterprise.name}.
Translate the following founder natural-language command into a structured executive action:

Instruction: "{instruction}"

Available Action Types:
- PAUSE_ENTERPRISE (parameters: {{'reason': string}})
- RESUME_ENTERPRISE (parameters: {{}})
- APPROVE_TASK (parameters: {{'task_title': string or 'task_id': string, 'comment': string}})
- REJECT_TASK (parameters: {{'task_title': string or 'task_id': string, 'comment': string}})
- CREATE_PROJECT (parameters: {{'name': string, 'description': string, 'budget': number}})
- CREATE_TASK (parameters: {{'title': string, 'description': string, 'priority': 'LOW'|'MEDIUM'|'HIGH'|'CRITICAL'}})
- PAUSE_AGENT (parameters: {{'agent_name_or_callsign': string}})
- RESUME_AGENT (parameters: {{'agent_name_or_callsign': string}})
- BROADCAST_MESSAGE (parameters: {{'content': string}})
- QUERY_METRICS (parameters: {{}})
- UNKNOWN (parameters: {{}})

Rules:
1. requires_confirmation MUST be true for sensitive operations (PAUSE_ENTERPRISE, REJECT_TASK, large budget allocation).
2. explanation must clearly inform the founder of the exact mutation to be applied.

Produce valid JSON with keys: 'action_type', 'parameters', 'explanation', 'requires_confirmation'.
"""
        try:
            parsed = await llm.generate_json(
                prompt=prompt,
                system_prompt="You are an enterprise executive command parser.",
                model="llama3.1:latest",
                temperature=0.1,
            )
            raw_action = str(parsed.get("action_type", "UNKNOWN")).upper()
            action_type = (
                ExecutiveActionType[raw_action]
                if raw_action in ExecutiveActionType.__members__
                else ExecutiveActionType.UNKNOWN
            )

            return StructuredExecutiveAction(
                action_type=action_type,
                parameters=parsed.get("parameters", {}),
                explanation=parsed.get(
                    "explanation",
                    f"Parsed executive instruction: {instruction}"
                ),
                requires_confirmation=bool(parsed.get("requires_confirmation", False)),
            )
        except Exception:
            return StructuredExecutiveAction(
                action_type=ExecutiveActionType.UNKNOWN,
                parameters={"raw_instruction": instruction},
                explanation=f"Could not translate instruction '{instruction}' into a structured action.",
                requires_confirmation=False,
            )

    @classmethod
    async def execute_executive_action(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        action: StructuredExecutiveAction,
    ) -> StructuredExecutiveAction:
        """Execute a validated executive action on the live enterprise backend."""
        await cls.verify_enterprise_ownership(db, enterprise_id, user_id)
        params = action.parameters

        if action.action_type == ExecutiveActionType.PAUSE_ENTERPRISE:
            res = await cls.toggle_company_pause(
                db, enterprise_id, user_id, pause=True, reason=params.get("reason")
            )
            action.executed = True
            action.execution_result = res
            return action

        elif action.action_type == ExecutiveActionType.RESUME_ENTERPRISE:
            res = await cls.toggle_company_pause(
                db, enterprise_id, user_id, pause=False
            )
            action.executed = True
            action.execution_result = res
            return action

        elif action.action_type == ExecutiveActionType.APPROVE_TASK:
            # Find task by ID or title match
            task_id = params.get("task_id")
            task_title = params.get("task_title", "")
            target_task: Optional[Task] = None

            if task_id:
                try:
                    t_res = await db.execute(
                        select(Task).where(
                            and_(Task.id == uuid.UUID(str(task_id)), Task.enterprise_id == enterprise_id)
                        )
                    )
                    target_task = t_res.scalar_one_or_none()
                except Exception:
                    pass

            if not target_task and task_title:
                t_res = await db.execute(
                    select(Task).where(
                        and_(
                            Task.enterprise_id == enterprise_id,
                            Task.title.ilike(f"%{task_title}%"),
                        )
                    )
                )
                target_task = t_res.scalars().first()

            if target_task:
                res = await cls.decide_approval(
                    db,
                    enterprise_id,
                    user_id,
                    str(target_task.id),
                    ApprovalDecisionRequest(
                        decision="APPROVE",
                        comment=params.get("comment", "Approved via Command Bar"),
                    ),
                )
                action.executed = True
                action.execution_result = res
            else:
                action.executed = False
                action.execution_result = {"error": f"Task matching '{task_title or task_id}' not found."}
            return action

        elif action.action_type == ExecutiveActionType.REJECT_TASK:
            task_id = params.get("task_id")
            task_title = params.get("task_title", "")
            target_task = None
            if task_id:
                try:
                    t_res = await db.execute(
                        select(Task).where(
                            and_(Task.id == uuid.UUID(str(task_id)), Task.enterprise_id == enterprise_id)
                        )
                    )
                    target_task = t_res.scalar_one_or_none()
                except Exception:
                    pass

            if not target_task and task_title:
                t_res = await db.execute(
                    select(Task).where(
                        and_(
                            Task.enterprise_id == enterprise_id,
                            Task.title.ilike(f"%{task_title}%"),
                        )
                    )
                )
                target_task = t_res.scalars().first()

            if target_task:
                res = await cls.decide_approval(
                    db,
                    enterprise_id,
                    user_id,
                    str(target_task.id),
                    ApprovalDecisionRequest(
                        decision="REJECT",
                        comment=params.get("comment", "Revisions requested via Command Bar"),
                    ),
                )
                action.executed = True
                action.execution_result = res
            else:
                action.executed = False
                action.execution_result = {"error": f"Task matching '{task_title or task_id}' not found."}
            return action

        elif action.action_type == ExecutiveActionType.CREATE_PROJECT:
            name = params.get("name", "Strategic Initiative")
            desc_text = params.get("description", "Created via Executive Command Bar.")
            budget = float(params.get("budget", 10000.0))

            project = Project(
                enterprise_id=enterprise_id,
                name=name,
                description=desc_text,
                budget_allocated=budget,
            )
            db.add(project)
            await db.commit()
            await db.refresh(project)

            action.executed = True
            action.execution_result = {"project_id": str(project.id), "name": project.name}
            return action

        elif action.action_type == ExecutiveActionType.BROADCAST_MESSAGE:
            content = params.get("content", "Executive broadcast announcement.")
            msg = AgentMessage(
                enterprise_id=enterprise_id,
                scope=MessageScopeEnum.ENTERPRISE_BROADCAST if hasattr(MessageScopeEnum, "ENTERPRISE_BROADCAST") else MessageScopeEnum.DIRECT,
                sender_type=ActorTypeEnum.CEO,
                sender_id=user_id,
                content=content,
            )
            db.add(msg)
            await db.commit()
            await db.refresh(msg)

            action.executed = True
            action.execution_result = {"message_id": str(msg.id), "content": content}
            return action

        elif action.action_type == ExecutiveActionType.QUERY_METRICS:
            overview = await cls.get_executive_overview(db, enterprise_id, user_id)
            action.executed = True
            action.execution_result = {
                "health_score": overview.business_health.overall_score,
                "status": overview.business_health.health_status,
                "operational_state": overview.business_health.system_operational_state,
                "tasks_total": overview.business_health.tasks_total,
                "tasks_completed": overview.business_health.tasks_completed,
            }
            return action

        else:
            action.executed = False
            action.execution_result = {"error": f"Action type '{action.action_type}' is not executable or recognized."}
            return action
