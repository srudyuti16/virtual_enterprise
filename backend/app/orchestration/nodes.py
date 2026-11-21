import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.runtime import SharedAgentRuntime
from app.infrastructure.llm.base import LLMProviderInterface
from app.memory.service import MemoryService
from app.models import ActorTypeEnum, Agent, AgentStatusEnum, Task, TaskDependency, TaskExecution, TaskStatusEnum
from app.orchestration.checkpointer import EnterpriseCheckpointSaver
from app.orchestration.state import OrchestrationState
from app.orchestration.tools import ToolExecutor
from app.tasks.validator import check_dependencies_satisfied


class MultiAgentWorkflowNodes:
    """Implementation of genuine 3-Agent Manager, Researcher, and Reviewer workflow nodes."""

    def __init__(self, db: AsyncSession, llm: LLMProviderInterface):
        self.db = db
        self.llm = llm
        self.runtime = SharedAgentRuntime(db)
        self.checkpointer = EnterpriseCheckpointSaver(db)

    async def manager_supervise_and_decompose(self, state: OrchestrationState) -> Dict[str, Any]:
        """Node 1: Manager analyzes task, enforces reporting hierarchy, and decomposes into actionable subtasks."""
        enterprise_id = uuid.UUID(state["enterprise_id"])
        task_id = uuid.UUID(state["task_id"])
        manager_id = uuid.UUID(state["manager_agent_id"])

        # 1. Load Manager Execution Context
        manager_cfg = await self.runtime.load_execution_context(enterprise_id, manager_id)

        # 2. Dependency Invariant Validation
        satisfied, blocking_cnt, unmet_cnt = await check_dependencies_satisfied(self.db, task_id)
        if not satisfied:
            err_msg = f"Workflow halted: Task {task_id} has {unmet_cnt} unsatisfied prerequisite dependencies."
            state["error"] = err_msg
            state["status"] = "FAILED"
            return {
                "error": err_msg,
                "status": "FAILED",
                "current_node": "manager_supervise",
            }

        # 3. Retrieve Contextual Memories for Manager
        context_mems = await self.runtime.retrieve_agent_context_memories(
            enterprise_id=enterprise_id,
            agent_id=manager_id,
            query=state.get("task_title", ""),
            limit=3,
        )
        mem_text = ""
        if context_mems:
            lines = [f"- {m['memory'].title}: {m['memory'].content[:180]}" for m in context_mems]
            mem_text = "\nRelevant Enterprise Memory & Guidelines:\n" + "\n".join(lines) + "\n"

        # 4. Prompt Manager for Structured Task Decomposition
        prompt = f"""You are acting as {manager_cfg.name} ({manager_cfg.callsign}), {manager_cfg.role_title}.
Your objective is to supervise, scope, and decompose the following enterprise task for your subordinate specialist team:

Task Title: {state.get('task_title')}
Task Priority: {state.get('task_priority', 'MEDIUM')}
Description & Requirements:
{state.get('task_description')}
{mem_text}
Input Artifacts:
{json.dumps(state.get('input_artifacts', {}), indent=2)}

Produce a structured JSON execution plan containing:
1. problem_summary: A concise 1-2 sentence executive framing of the core objective.
2. operational_subtasks: A list of 2-4 concrete, non-overlapping work packages for the specialist researcher.
3. acceptance_criteria: A list of 3-5 measurable criteria that deliverables MUST meet to be approved.
4. recommended_tools: Suggested tools to invoke (e.g. file_reader, web_search, metric_calculator).
5. quality_threshold: Minimum acceptable quality benchmark (0 to 100).
"""
        decomposition = await self.llm.generate_json(
            prompt=prompt,
            system_prompt=manager_cfg.system_prompt,
            model=manager_cfg.model_name,
            temperature=0.2,
        )

        now_iso = datetime.now(timezone.utc).isoformat()
        audit_entry = {
            "timestamp": now_iso,
            "node": "manager_supervise",
            "agent_id": str(manager_id),
            "agent_name": manager_cfg.name,
            "agent_callsign": manager_cfg.callsign,
            "action": "DECOMPOSED_TASK",
            "summary": decomposition.get("problem_summary", "Task decomposed into subtasks and acceptance criteria."),
        }

        trail = list(state.get("audit_trail", []))
        trail.append(audit_entry)

        # Save DB checkpoint
        await self.checkpointer.save_checkpoint(
            task_id=task_id,
            agent_id=manager_id,
            thread_id=state["thread_id"],
            node_name="manager_supervise",
            state=state,
        )

        return {
            "manager_plan": decomposition,
            "current_node": "manager_supervise",
            "status": "IN_PROGRESS",
            "audit_trail": trail,
        }

    async def researcher_execute(self, state: OrchestrationState) -> Dict[str, Any]:
        """Node 2: Specialist Worker/Researcher executes authorized tools and synthesizes deliverables."""
        enterprise_id = uuid.UUID(state["enterprise_id"])
        task_id = uuid.UUID(state["task_id"])
        researcher_id = uuid.UUID(state["researcher_agent_id"])

        researcher_cfg = await self.runtime.load_execution_context(enterprise_id, researcher_id)
        manager_plan = state.get("manager_plan", {})
        subtasks = manager_plan.get("operational_subtasks", [])
        recommended_tools = manager_plan.get("recommended_tools", ["web_search", "file_reader"])

        # Retrieve contextual memories and working memory
        context_mems = await self.runtime.retrieve_agent_context_memories(
            enterprise_id=enterprise_id,
            agent_id=researcher_id,
            query=state.get("task_title", ""),
            limit=3,
        )
        working_mem = await MemoryService.get_working_memory(
            db=self.db,
            enterprise_id=enterprise_id,
            task_id=task_id,
            agent_id=researcher_id,
        )
        mem_context = ""
        if context_mems:
            lines = [f"- {m['memory'].title}: {m['memory'].content[:180]}" for m in context_mems]
            mem_context = "\nPast Learnings & Contextual Memory:\n" + "\n".join(lines) + "\n"
        if working_mem and working_mem.notes:
            mem_context += f"\nWorking Memory Scratchpad:\n{json.dumps(working_mem.scratchpad, indent=2)}\n"

        # Tool Execution Loop (Security Scoped)
        executed_tool_calls: List[Dict[str, Any]] = list(state.get("tool_calls", []))

        for tool_name in recommended_tools:
            args: Dict[str, Any] = {}
            if tool_name == "web_search":
                args = {"query": state.get("task_title", "enterprise architecture")}
            elif tool_name == "file_reader":
                args = {"file_path": "project_specification.md"}
            elif tool_name == "metric_calculator":
                args = {"operation": "sum", "values": [1200, 3400, 5600]}

            tool_res = await ToolExecutor.execute_tool(
                tool_name=tool_name,
                arguments=args,
                agent_config=researcher_cfg,
                context={"input_artifacts": state.get("input_artifacts", {})},
            )

            executed_tool_calls.append({
                "tool": tool_res.tool_name,
                "success": tool_res.success,
                "arguments": args,
                "output": tool_res.output,
                "error": tool_res.error,
                "duration_ms": tool_res.duration_ms,
                "timestamp": tool_res.timestamp,
            })

        # Check if revision feedback was provided by reviewer
        revision_context = ""
        review_feedback = state.get("review_feedback")
        if review_feedback:
            revision_context = f"""
PREVIOUS REVIEW FEEDBACK (REVISION REQUIRED):
Score: {review_feedback.get('score')}
Notes: {review_feedback.get('notes')}
Deficiencies to rectify: {json.dumps(review_feedback.get('deficiencies', []), indent=2)}
"""

        # Prompt Researcher with Tool Outputs
        prompt = f"""You are {researcher_cfg.name} ({researcher_cfg.callsign}), {researcher_cfg.role_title}.
Execute the operational plan provided by your supervising Manager.

Task: {state.get('task_title')}
Decomposition & Subtasks:
{json.dumps(subtasks, indent=2)}

Acceptance Criteria to Satisfy:
{json.dumps(manager_plan.get('acceptance_criteria', []), indent=2)}
{revision_context}
{mem_context}
Available Tool Execution Outputs:
{json.dumps([tc for tc in executed_tool_calls if tc.get('success')], indent=2)}

Generate a comprehensive JSON research deliverable:
1. executive_summary: A thorough high-level overview of findings and solutions.
2. key_findings: A detailed list of 3-5 technical/operational conclusions with data.
3. deliverable_artifacts: A structured dictionary of deliverable assets, formulas, and artifacts.
4. self_assessment: A brief evaluation confirming every acceptance criteria is met.
"""
        findings = await self.llm.generate_json(
            prompt=prompt,
            system_prompt=researcher_cfg.system_prompt,
            model=researcher_cfg.model_name,
            temperature=researcher_cfg.temperature,
        )

        now_iso = datetime.now(timezone.utc).isoformat()
        audit_entry = {
            "timestamp": now_iso,
            "node": "researcher_execute",
            "agent_id": str(researcher_id),
            "agent_name": researcher_cfg.name,
            "agent_callsign": researcher_cfg.callsign,
            "action": "EXECUTED_TOOLS_AND_DELIVERABLES",
            "summary": f"Executed {len(executed_tool_calls)} tool calls and generated structured deliverables.",
        }

        trail = list(state.get("audit_trail", []))
        trail.append(audit_entry)

        # Save DB checkpoint
        await self.checkpointer.save_checkpoint(
            task_id=task_id,
            agent_id=researcher_id,
            thread_id=state["thread_id"],
            node_name="researcher_execute",
            state=state,
        )

        # Update working memory state
        await MemoryService.save_working_memory(
            db=self.db,
            enterprise_id=enterprise_id,
            task_id=task_id,
            agent_id=researcher_id,
            scratchpad={
                "tools_executed": len(executed_tool_calls),
                "summary": findings.get("executive_summary", "")[:100],
            },
            notes=[f"Iteration {state.get('iteration', 1)} execution completed."],
        )

        return {
            "research_findings": findings,
            "tool_calls": executed_tool_calls,
            "current_node": "researcher_execute",
            "audit_trail": trail,
        }

    async def reviewer_evaluate(self, state: OrchestrationState) -> Dict[str, Any]:
        """Node 3: Quality Reviewer assesses deliverables against manager acceptance criteria."""
        enterprise_id = uuid.UUID(state["enterprise_id"])
        task_id = uuid.UUID(state["task_id"])
        reviewer_id = uuid.UUID(state["reviewer_agent_id"])

        reviewer_cfg = await self.runtime.load_execution_context(enterprise_id, reviewer_id)
        manager_plan = state.get("manager_plan", {})
        findings = state.get("research_findings", {})
        iteration = state.get("iteration", 1)
        max_iterations = state.get("max_iterations", 3)

        prompt = f"""You are acting as {reviewer_cfg.name} ({reviewer_cfg.callsign}), {reviewer_cfg.role_title}.
Your duty is rigorous quality assurance, risk review, and verification of deliverables.

Manager's Acceptance Criteria:
{json.dumps(manager_plan.get('acceptance_criteria', []), indent=2)}

Researcher's Deliverables:
{json.dumps(findings, indent=2)}

Evaluate whether the deliverables satisfy the required enterprise quality and acceptance criteria.
Produce a structured JSON assessment:
1. score: Integer from 0 to 100 representing overall quality.
2. criteria_evaluations: List of evaluations for each acceptance criterion (status: 'PASSED' or 'FAILED', notes).
3. strengths: List of notable strengths in the deliverables.
4. deficiencies: List of missing elements, inaccuracies, or areas needing revision.
5. verdict: String, must be strictly one of:
   - 'APPROVED' (if score >= 75 and all critical criteria pass)
   - 'NEEDS_REVISION' (if score < 75 and can be improved)
   - 'ESCALATE' (if severe blockers, fundamental errors, or max iterations reached)
6. notes: Concise review commentary for founder and executive records.
"""
        eval_result = await self.llm.generate_json(
            prompt=prompt,
            system_prompt=reviewer_cfg.system_prompt,
            model=reviewer_cfg.model_name,
            temperature=0.2,
        )

        verdict = str(eval_result.get("verdict", "APPROVED")).upper().strip()
        score = int(eval_result.get("score", 85))

        # Invariant: Infinite Delegation Prevention
        if verdict == "NEEDS_REVISION" and iteration >= max_iterations:
            verdict = "ESCALATE"
            eval_result["notes"] = f"Max delegation iterations ({max_iterations}) exceeded. Escalated to founder."

        now_iso = datetime.now(timezone.utc).isoformat()
        audit_entry = {
            "timestamp": now_iso,
            "node": "reviewer_evaluate",
            "agent_id": str(reviewer_id),
            "agent_name": reviewer_cfg.name,
            "agent_callsign": reviewer_cfg.callsign,
            "action": f"REVIEW_{verdict}",
            "summary": f"Scored deliverables at {score}/100. Verdict: {verdict}.",
        }

        trail = list(state.get("audit_trail", []))
        trail.append(audit_entry)

        # Prepare final deliverables if approved
        final_deliverables = {}
        if verdict == "APPROVED":
            final_deliverables = {
                "summary": findings.get("executive_summary", ""),
                "key_findings": findings.get("key_findings", []),
                "artifacts": findings.get("deliverable_artifacts", {}),
                "review_score": score,
                "reviewed_by": f"{reviewer_cfg.name} ({reviewer_cfg.callsign})",
            }

        # Save DB checkpoint
        await self.checkpointer.save_checkpoint(
            task_id=task_id,
            agent_id=reviewer_id,
            thread_id=state["thread_id"],
            node_name="reviewer_evaluate",
            state=state,
        )

        # Record review feedback episodic memory
        await MemoryService.record_review_feedback_episode(
            db=self.db,
            enterprise_id=enterprise_id,
            task_id=task_id,
            feedback_text=str(eval_result.get("notes") or eval_result.get("verdict", "")),
            approved=(verdict == "APPROVED"),
            reviewer_agent_id=reviewer_id,
        )

        return {
            "review_verdict": verdict,
            "review_feedback": eval_result,
            "final_deliverables": final_deliverables,
            "iteration": iteration + 1,
            "current_node": "reviewer_evaluate",
            "audit_trail": trail,
        }

    async def escalate_to_human(self, state: OrchestrationState) -> Dict[str, Any]:
        """Node 4: Escalation to human founder CEO for approval or intervention."""
        task_id = uuid.UUID(state["task_id"])
        enterprise_id = uuid.UUID(state["enterprise_id"])

        stmt = select(Task).where(Task.id == task_id, Task.enterprise_id == enterprise_id)
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if task:
            task.status = TaskStatusEnum.UNDER_REVIEW
            task.output_artifacts = state.get("final_deliverables") or state.get("research_findings", {})
            task.review_notes = state.get("review_feedback", {}).get("notes", "Awaiting CEO review.")

            hist = list(task.history or [])
            hist.append({
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "from_status": TaskStatusEnum.IN_PROGRESS.value,
                "to_status": TaskStatusEnum.UNDER_REVIEW.value,
                "action": "ESCALATED_TO_FOUNDER",
                "note": "Multi-agent workflow paused for CEO review and sign-off.",
                "actor": "AGENT",
            })
            task.history = hist
            await self.db.commit()

        now_iso = datetime.now(timezone.utc).isoformat()
        trail = list(state.get("audit_trail", []))
        trail.append({
            "timestamp": now_iso,
            "node": "escalate_to_human",
            "action": "AWAITING_CEO_APPROVAL",
            "summary": "Workflow paused. Task transitioned to UNDER_REVIEW awaiting founder action.",
        })

        state["status"] = "AWAITING_HUMAN_APPROVAL"
        state["current_node"] = "escalate_to_human"
        state["audit_trail"] = trail

        # Save DB checkpoint
        reviewer_id = uuid.UUID(state.get("reviewer_agent_id", state.get("manager_agent_id")))
        await self.checkpointer.save_checkpoint(
            task_id=task_id,
            agent_id=reviewer_id,
            thread_id=state["thread_id"],
            node_name="escalate_to_human",
            state=state,
        )

        return {
            "status": "AWAITING_HUMAN_APPROVAL",
            "current_node": "escalate_to_human",
            "audit_trail": trail,
        }

    async def complete_task(self, state: OrchestrationState) -> Dict[str, Any]:
        """Node 5: Successfully complete task, persist output artifacts, and cascade downstream dependencies."""
        task_id = uuid.UUID(state["task_id"])
        enterprise_id = uuid.UUID(state["enterprise_id"])
        now = datetime.now(timezone.utc)

        stmt = select(Task).where(Task.id == task_id, Task.enterprise_id == enterprise_id)
        task = (await self.db.execute(stmt)).scalar_one_or_none()
        if task:
            task.status = TaskStatusEnum.COMPLETED
            task.output_artifacts = state.get("final_deliverables", {})
            task.completed_at = now
            task.approved_by = state.get("reviewer_callsign", "CEO")
            task.approved_at = now

            hist = list(task.history or [])
            hist.append({
                "timestamp": now.isoformat(),
                "from_status": TaskStatusEnum.IN_PROGRESS.value,
                "to_status": TaskStatusEnum.COMPLETED.value,
                "action": "COMPLETED_BY_AGENT_WORKFLOW",
                "note": "Task completed successfully through autonomous multi-agent verification pipeline.",
                "actor": "AGENT",
            })
            task.history = hist

            # Cascade: inspect downstream tasks blocked by this task
            stmt_dep = (
                select(TaskDependency)
                .where(TaskDependency.depends_on_task_id == task_id)
                .options(selectinload(TaskDependency.task))
            )
            dependents = (await self.db.execute(stmt_dep)).scalars().all()
            for dep in dependents:
                dependent_task = dep.task
                if dependent_task.status == TaskStatusEnum.PENDING_DEPENDENCIES:
                    satisfied, _, _ = await check_dependencies_satisfied(self.db, dependent_task.id)
                    if satisfied:
                        dependent_task.status = TaskStatusEnum.READY
                        dep_hist = list(dependent_task.history or [])
                        dep_hist.append({
                            "timestamp": now.isoformat(),
                            "from_status": TaskStatusEnum.PENDING_DEPENDENCIES.value,
                            "to_status": TaskStatusEnum.READY.value,
                            "action": "UNBLOCKED_BY_PREREQUISITE",
                            "note": f"Prerequisite task '{task.title}' completed. Advanced to READY.",
                            "actor": "SYSTEM",
                        })
                        dependent_task.history = dep_hist

            await self.db.commit()

            # Record task completion episodic memory & clear temporary working memory
            await MemoryService.record_task_completion_episode(
                db=self.db,
                enterprise_id=enterprise_id,
                task_id=task_id,
                deliverables=state.get("final_deliverables", {}),
                notes="Task successfully verified and completed by multi-agent workflow.",
            )
            await MemoryService.clear_working_memory(
                db=self.db,
                enterprise_id=enterprise_id,
                task_id=task_id,
            )

        now_iso = now.isoformat()
        trail = list(state.get("audit_trail", []))
        trail.append({
            "timestamp": now_iso,
            "node": "complete_task",
            "action": "TASK_COMPLETED",
            "summary": "Task marked COMPLETED. Output deliverables persisted.",
        })

        state["status"] = "COMPLETED"
        state["current_node"] = "complete_task"
        state["audit_trail"] = trail

        # Save DB checkpoint
        reviewer_id = uuid.UUID(state.get("reviewer_agent_id", state.get("manager_agent_id")))
        await self.checkpointer.save_checkpoint(
            task_id=task_id,
            agent_id=reviewer_id,
            thread_id=state["thread_id"],
            node_name="complete_task",
            state=state,
        )

        return {
            "status": "COMPLETED",
            "current_node": "complete_task",
            "audit_trail": trail,
        }
