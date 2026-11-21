from typing import Any, Dict, List, Optional
from typing_extensions import TypedDict


class OrchestrationState(TypedDict, total=False):
    """LangGraph shared state dictionary passed across multi-agent workflow nodes."""

    # Workflow Identity
    task_id: str
    enterprise_id: str
    thread_id: str
    iteration: int
    max_iterations: int

    # Agent Network
    manager_agent_id: str
    manager_name: str
    manager_callsign: str

    researcher_agent_id: str
    researcher_name: str
    researcher_callsign: str

    reviewer_agent_id: str
    reviewer_name: str
    reviewer_callsign: str

    # Task Specifications
    task_title: str
    task_description: str
    task_priority: str
    requires_human_approval: bool
    input_artifacts: Dict[str, Any]

    # Node 1: Manager Decomposition & Guidance
    manager_plan: Dict[str, Any]

    # Node 2: Worker Execution & Scoped Tool Calls
    research_findings: Dict[str, Any]
    tool_calls: List[Dict[str, Any]]

    # Node 3: Reviewer Evaluation
    review_verdict: str  # "APPROVED" | "NEEDS_REVISION" | "ESCALATE"
    review_feedback: Dict[str, Any]

    # Node 4 & 5: Completion and Escalation
    final_deliverables: Dict[str, Any]
    human_approval_required: bool
    human_decision: Optional[str]
    human_notes: Optional[str]

    # Audit & Observability
    current_node: str
    status: str  # "IN_PROGRESS" | "AWAITING_HUMAN_APPROVAL" | "COMPLETED" | "FAILED"
    error: Optional[str]
    audit_trail: List[Dict[str, Any]]
