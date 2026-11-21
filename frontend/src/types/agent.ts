export type AgentStatus =
  | 'CREATED'
  | 'IDLE'
  | 'QUEUED'
  | 'REASONING'
  | 'EXECUTING_TOOL'
  | 'AWAITING_APPROVAL'
  | 'PAUSED'
  | 'FAILED'
  | 'TERMINATED';

export interface AgentScopedPermissions {
  approval_threshold_usd: number;
  max_daily_budget_usd: number;
  can_delegate_tasks: boolean;
  can_hire_subordinates: boolean;
  requires_founder_approval: boolean;
  allowed_scopes: string[];
}

export interface AgentToolAccess {
  allowed_tools: string[];
  denied_tools: string[];
}

export interface AgentLLMConfig {
  provider: string;
  model_name: string;
  temperature: number;
  max_tokens: number;
}

export interface AgentSupervisorBrief {
  id: string;
  name: string;
  callsign: string;
  role_title: string;
  status: AgentStatus;
}

export interface AgentSummary {
  id: string;
  enterprise_id: string;
  department_id: string;
  department_code: string;
  department_name: string;
  role_id: string;
  role_title: string;
  role_level: string;
  supervisor_agent_id: string | null;
  supervisor_name: string | null;
  name: string;
  callsign: string;
  avatar_url: string | null;
  status: AgentStatus;
  model_name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LifecycleHistoryItem {
  timestamp: string;
  from_status: string | null;
  to_status: string;
  action: string;
  reason?: string;
  actor_id?: string;
}

export interface AgentDetail {
  id: string;
  enterprise_id: string;
  department_id: string;
  department_code: string;
  department_name: string;
  role_id: string;
  role_title: string;
  role_level: string;
  supervisor_agent_id: string | null;
  supervisor: AgentSupervisorBrief | null;
  subordinates: AgentSupervisorBrief[];
  name: string;
  callsign: string;
  avatar_url: string | null;
  system_prompt: string;
  status: AgentStatus;
  llm_provider: string;
  model_name: string;
  temperature: number;
  max_tokens: number;
  capabilities: string[];
  memory_reference: string;
  tool_access: AgentToolAccess;
  scoped_permissions: AgentScopedPermissions;
  kpis: string[];
  lifecycle_history: LifecycleHistoryItem[];
  total_tokens_consumed: number;
  total_cost_accrued: number;
  current_task_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AgentProvisionRequest {
  org_hierarchy_id?: string;
  default_model?: string;
  default_provider?: string;
}

export interface AgentCreateRequest {
  department_id: string;
  role_id: string;
  supervisor_agent_id?: string;
  name: string;
  callsign?: string;
  avatar_url?: string;
  system_prompt?: string;
  capabilities?: string[];
  llm_config?: AgentLLMConfig;
  tool_access?: AgentToolAccess;
  scoped_permissions?: AgentScopedPermissions;
  kpis?: string[];
}

export interface AgentUpdateRequest {
  name?: string;
  callsign?: string;
  avatar_url?: string;
  system_prompt?: string;
  capabilities?: string[];
  supervisor_agent_id?: string | null;
  llm_config?: AgentLLMConfig;
  tool_access?: AgentToolAccess;
  scoped_permissions?: AgentScopedPermissions;
  kpis?: string[];
}

export interface AgentLifecycleTransitionRequest {
  action: 'activate' | 'pause' | 'resume' | 'terminate' | 'reset' | 'recommission';
  reason?: string;
}

export interface AgentRuntimeConfig {
  agent_id: string;
  enterprise_id: string;
  name: string;
  callsign: string;
  role_title: string;
  department_code: string;
  system_prompt: string;
  memory_reference: string;
  llm_provider: string;
  model_name: string;
  temperature: number;
  max_tokens: number;
  allowed_tools: string[];
  denied_tools: string[];
  approval_threshold_usd: number;
  max_daily_budget_usd: number;
  can_delegate_tasks: boolean;
  requires_founder_approval: boolean;
}
