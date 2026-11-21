export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';

export type TaskStatus =
  | 'BACKLOG'
  | 'PENDING_DEPENDENCIES'
  | 'READY'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'BLOCKED'
  | 'UNDER_REVIEW'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type TaskDependencyType = 'BLOCKING' | 'NON_BLOCKING' | 'INFORMATIONAL';

export interface Project {
  id: string;
  enterprise_id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  target_deadline: string | null;
  budget_allocated: number;
  budget_spent: number;
  total_tasks: number;
  completed_tasks: number;
  progress_percentage: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectCreateInput {
  name: string;
  description?: string;
  target_deadline?: string;
  budget_allocated?: number;
  status?: ProjectStatus;
}

export interface ProjectUpdateInput {
  name?: string;
  description?: string;
  status?: ProjectStatus;
  target_deadline?: string;
  budget_allocated?: number;
  budget_spent?: number;
}

export interface TaskDependency {
  id: string;
  task_id: string;
  depends_on_task_id: string;
  depends_on_task_title?: string | null;
  depends_on_task_status?: TaskStatus | null;
  dependency_type: TaskDependencyType;
  created_at: string;
}

export interface TaskSummary {
  id: string;
  enterprise_id: string;
  project_id: string | null;
  project_name?: string | null;
  department_id: string;
  department_code: string;
  assigned_agent_id: string | null;
  assigned_agent_name?: string | null;
  assigned_agent_callsign?: string | null;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  requires_approval: boolean;
  deadline: string | null;
  blocking_dependencies_count: number;
  unsatisfied_dependencies_count: number;
  has_output_artifacts: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaskDetail {
  id: string;
  enterprise_id: string;
  project_id: string | null;
  project_name?: string | null;
  department_id: string;
  department_code: string;
  department_name: string;
  assigned_agent_id: string | null;
  assigned_agent_name?: string | null;
  assigned_agent_callsign?: string | null;
  assigned_agent_avatar?: string | null;
  created_by_actor_type: 'CEO' | 'SYSTEM' | 'AGENT';
  created_by_actor_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  depth: number;
  requires_approval: boolean;
  approved_by?: string | null;
  approved_at?: string | null;
  review_notes?: string | null;
  input_artifacts: Record<string, any>;
  output_artifacts: Record<string, any>;
  deliverables: Record<string, any>;
  error_details?: Record<string, any> | null;
  deadline: string | null;
  started_at: string | null;
  completed_at: string | null;
  dependencies: TaskDependency[];
  dependents: TaskDependency[];
  history: Array<{
    timestamp: string;
    from_status: string | null;
    to_status: string;
    action: string;
    note?: string | null;
    actor: string;
  }>;
  created_at: string;
  updated_at: string;
}

export interface TaskCreateInput {
  project_id?: string | null;
  department_id?: string | null;
  assigned_agent_id?: string | null;
  title: string;
  description?: string;
  priority?: TaskPriority;
  deadline?: string | null;
  requires_approval?: boolean;
  input_artifacts?: Record<string, any>;
  dependency_task_ids?: string[];
  dependency_ids?: string[];
}

export interface TaskUpdateInput {
  project_id?: string | null;
  department_id?: string | null;
  assigned_agent_id?: string | null;
  title?: string;
  description?: string;
  priority?: TaskPriority;
  status?: TaskStatus;
  deadline?: string | null;
  requires_approval?: boolean;
  input_artifacts?: Record<string, any>;
  output_artifacts?: Record<string, any>;
}

export interface TaskReviewInput {
  action: 'submit' | 'approve' | 'request_changes';
  output_artifacts?: Record<string, any>;
  deliverables?: Record<string, any>;
  review_notes?: string;
}

export interface TaskStatusTransitionInput {
  target_status: TaskStatus;
  note?: string;
}

export interface KanbanColumn {
  status: TaskStatus;
  label: string;
  count: number;
  tasks: TaskSummary[];
}

export interface KanbanBoard {
  enterprise_id: string;
  project_id: string | null;
  columns: KanbanColumn[];
  total_tasks: number;
}
