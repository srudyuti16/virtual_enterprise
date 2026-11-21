export interface DepartmentRecommendation {
  code: string;
  name: string;
  rationale: string;
  suggested_roles: string[];
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  key_responsibilities: string[];
}

export interface OperationalCapability {
  name: string;
  description: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  owning_department_code: string;
}

export interface DependencyMap {
  capability_or_department: string;
  depends_on: string;
  reason: string;
}

export interface RiskAssumption {
  type: 'ASSUMPTION' | 'UNCERTAINTY' | 'RISK';
  description: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  mitigation_strategy: string;
}

export interface StructuredBusinessBlueprint {
  industry: string;
  business_model: string;
  target_audience: string[];
  strategic_objectives: string[];
  executive_summary: string;
  required_departments: DepartmentRecommendation[];
  operational_capabilities: OperationalCapability[];
  dependencies: DependencyMap[];
  assumptions_and_uncertainties: RiskAssumption[];
}

export type AnalysisStatus = 'GENERATED' | 'MODIFIED' | 'APPROVED' | 'SUPERSEDED';

export interface BusinessAnalysis {
  id: string;
  enterprise_id: string;
  version: number;
  status: AnalysisStatus;
  blueprint_data: StructuredBusinessBlueprint;
  founder_modifications: Record<string, any>;
  llm_provider: string;
  model_name: string;
  prompt_tokens: number;
  completion_tokens: number;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
}
