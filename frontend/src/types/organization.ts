export type OrgRoleLevel = 'EXECUTIVE' | 'MANAGERIAL' | 'OPERATIONAL';

export interface OrgRole {
  role_id: string;
  title: string;
  department_code: string;
  level: OrgRoleLevel;
  reports_to: string | null;
  responsibilities: string[];
  deliverables: string[];
  skills: string[];
  tools: string[];
  kpis: string[];
  is_consolidated: boolean;
  explanation: string;
}

export interface OrgDepartment {
  code: string;
  name: string;
  purpose: string;
  budget_percentage: number;
  head_role_id?: string | null;
}

export interface ConsolidationAdvice {
  stage: string;
  recommendation: string;
  consolidated_roles: string[];
}

export interface StructuredOrgHierarchy {
  departments: OrgDepartment[];
  roles: OrgRole[];
  consolidation_summary: string;
  consolidation_recommendations: ConsolidationAdvice[];
  stage_adaptations: string;
}

export type OrgStatus = 'GENERATED' | 'MODIFIED' | 'APPROVED' | 'SUPERSEDED';

export interface OrganizationHierarchyResponse {
  id: string;
  enterprise_id: string;
  blueprint_id?: string | null;
  version: number;
  status: OrgStatus;
  org_data: StructuredOrgHierarchy;
  founder_modifications: Record<string, any>;
  llm_provider: string;
  model_name: string;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReactFlowNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: OrgRole & {
    department_name?: string;
  };
}

export interface ReactFlowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  type?: string;
  animated?: boolean;
}

export interface ReactFlowGraphResponse {
  nodes: ReactFlowNode[];
  edges: ReactFlowEdge[];
}

export interface OrgGenerateRequest {
  blueprint_id?: string;
  target_stage?: string;
  model?: string;
  custom_requirements?: string;
}

export interface OrgUpdateRequest {
  org_data: StructuredOrgHierarchy;
}

export interface OrgApproveRequest {
  sync_to_departments: boolean;
}
