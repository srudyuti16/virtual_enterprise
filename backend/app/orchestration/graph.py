from typing import Literal
from langgraph.graph import StateGraph, START, END
from sqlalchemy.ext.asyncio import AsyncSession

from app.infrastructure.llm.base import LLMProviderInterface
from app.orchestration.nodes import MultiAgentWorkflowNodes
from app.orchestration.state import OrchestrationState


def route_after_review(state: OrchestrationState) -> Literal["researcher_execute", "escalate_to_human", "complete_task"]:
    """Conditional routing logic based on reviewer verdict, iteration count, and founder approval flag."""
    verdict = state.get("review_verdict", "APPROVED").upper()
    iteration = state.get("iteration", 1)
    max_iterations = state.get("max_iterations", 3)
    requires_human_approval = state.get("requires_human_approval", False)

    if verdict == "NEEDS_REVISION":
        # Guardrail: Prevent infinite delegation loops
        if iteration <= max_iterations:
            return "researcher_execute"
        return "escalate_to_human"

    if verdict == "ESCALATE":
        return "escalate_to_human"

    # Verdict is APPROVED
    if requires_human_approval:
        return "escalate_to_human"

    return "complete_task"


def build_multi_agent_workflow(db: AsyncSession, llm: LLMProviderInterface):
    """Construct and compile the genuine 3-Agent Manager, Researcher, and Reviewer StateGraph."""
    nodes = MultiAgentWorkflowNodes(db=db, llm=llm)

    workflow = StateGraph(OrchestrationState)

    # Add Nodes
    workflow.add_node("manager_supervise", nodes.manager_supervise_and_decompose)
    workflow.add_node("researcher_execute", nodes.researcher_execute)
    workflow.add_node("reviewer_evaluate", nodes.reviewer_evaluate)
    workflow.add_node("escalate_to_human", nodes.escalate_to_human)
    workflow.add_node("complete_task", nodes.complete_task)

    # Add Edges
    workflow.add_edge(START, "manager_supervise")
    workflow.add_edge("manager_supervise", "researcher_execute")
    workflow.add_edge("researcher_execute", "reviewer_evaluate")

    # Conditional Review Routing
    workflow.add_conditional_edges(
        "reviewer_evaluate",
        route_after_review,
        {
            "researcher_execute": "researcher_execute",
            "escalate_to_human": "escalate_to_human",
            "complete_task": "complete_task",
        },
    )

    workflow.add_edge("escalate_to_human", END)
    workflow.add_edge("complete_task", END)

    return workflow.compile()
