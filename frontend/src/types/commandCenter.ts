export type HealthStatus = 'EXCELLENT' | 'HEALTHY' | 'NEEDS_ATTENTION' | 'CRITICAL';

export type OperationalState = 'ACTIVE' | 'PAUSED_BY_FOUNDER';

export type ExecutiveActionType =
  | 'PAUSE_ENTERPRISE'
  | 'RESUME_ENTERPRISE'
  | 'APPROVE_TASK'
  | 'REJECT_TASK'
  | 'CREATE_PROJECT'
  | 'CREATE_TASK'
  | 'PAUSE_AGENT'
  | 'RESUME_AGENT'
  | 'BROADCAST_MESSAGE'
  | 'QUERY_METRICS'
  | 'UNKNOWN';

export interface BusinessHealthMetric {
  overall_score: number;
  health_status: HealthStatus;
  system_operational_state: OperationalState;
  task_completion_rate: number;
  tasks_total: number;
  tasks_completed: number;
  tasks_in_progress: number;
  tasks_blocked: number;
  tasks_under_review: number;
  budget_allocated: number;
  budget_spent: number;
  budget_utilization_rate: number;
  active_agents_count: number;
  total_agents_count: number;
}

export interface DepartmentWorkforceMetric {
  department_id: string;
  department_code: string;
  department_name: string;
  agents_count: number;
  by_status: Record<string, number>;
}

export interface WorkforceStatistics {
  total_agents: number;
  active_agents: number;
  paused_agents: number;
  failed_agents: number;
  by_department: DepartmentWorkforceMetric[];
  by_level: Record<string, number>;
  by_status: Record<string, number>;
}

export interface ProjectProgressMetric {
  id: string;
  name: string;
  status: string;
  completion_percentage: number;
  tasks_total: number;
  tasks_completed: number;
  tasks_in_progress: number;
  budget_allocated: number;
  budget_spent: number;
  target_deadline?: string | null;
}

export interface DepartmentPerformanceMetric {
  id: string;
  code: string;
  name: string;
  agents_count: number;
  tasks_total: number;
  tasks_completed: number;
  tasks_in_progress: number;
  tasks_blocked: number;
  completion_rate: number;
}

export interface ActivityFeedItem {
  id: string;
  source_type: string;
  actor_type: string;
  actor_name: string;
  action: string;
  description: string;
  entity_type: string;
  entity_id?: string | null;
  timestamp: string;
  metadata: Record<string, any>;
}

export interface PendingApprovalItem {
  id: string;
  approval_type: string;
  title: string;
  description: string;
  priority: string;
  requested_by: string;
  agent_id?: string | null;
  task_id?: string | null;
  proposed_payload: Record<string, any>;
  created_at: string;
}

export interface ExecutiveOverviewResponse {
  enterprise_id: string;
  enterprise_name: string;
  stage: string;
  business_health: BusinessHealthMetric;
  workforce_statistics: WorkforceStatistics;
  project_progress: ProjectProgressMetric[];
  department_performance: DepartmentPerformanceMetric[];
  pending_approvals_count: number;
  recent_activity: ActivityFeedItem[];
}

export interface StructuredExecutiveAction {
  action_type: ExecutiveActionType;
  parameters: Record<string, any>;
  explanation: string;
  requires_confirmation: boolean;
  executed: boolean;
  execution_result?: Record<string, any> | null;
}

export interface ApprovalDecisionRequest {
  decision: 'APPROVE' | 'REJECT' | 'MODIFY';
  comment?: string;
  modified_payload?: Record<string, any>;
}
