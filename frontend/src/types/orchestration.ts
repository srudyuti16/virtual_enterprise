export interface WorkflowExecuteRequest {
  max_iterations?: number;
  timeout_seconds?: number;
}

export interface WorkflowResumeRequest {
  action: 'approve' | 'request_changes';
  feedback_notes?: string;
}

export interface ToolCallLog {
  tool: string;
  success: boolean;
  arguments: Record<string, any>;
  output: any;
  error?: string | null;
  duration_ms: number;
  timestamp: string;
}

export interface AuditTrailEntry {
  timestamp: string;
  node: string;
  agent_id?: string;
  agent_name?: string;
  agent_callsign?: string;
  action: string;
  summary: string;
}

export interface WorkflowStatusResponse {
  task_id: string;
  has_workflow: boolean;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'AWAITING_HUMAN_APPROVAL' | 'COMPLETED' | 'FAILED';
  current_node?: string | null;
  iteration?: number;
  manager_name?: string | null;
  researcher_name?: string | null;
  reviewer_name?: string | null;
  review_verdict?: 'APPROVED' | 'NEEDS_REVISION' | 'ESCALATE' | null;
  manager_plan?: {
    problem_summary?: string;
    operational_subtasks?: string[];
    acceptance_criteria?: string[];
    recommended_tools?: string[];
    quality_threshold?: number;
  } | null;
  research_findings?: {
    executive_summary?: string;
    key_findings?: string[];
    deliverable_artifacts?: Record<string, any>;
    self_assessment?: string;
  } | null;
  tool_calls?: ToolCallLog[];
  final_deliverables?: Record<string, any>;
  audit_trail?: AuditTrailEntry[];
  checkpoint_id?: string | null;
  saved_at?: string | null;
}
