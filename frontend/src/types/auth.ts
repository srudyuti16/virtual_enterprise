export interface User {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type BusinessStage = 'IDEATION' | 'MVP' | 'EARLY_STAGE' | 'GROWTH' | 'SCALE';

export interface Enterprise {
  id: string;
  owner_id?: string | null;
  name: string;
  slug: string;
  description?: string | null;
  stage: BusinessStage;
  industry: string;
  goals: string[];
  mission_statement?: string | null;
  primary_currency: string;
  global_budget_cap: number;
  current_burn: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface EnterpriseCreateInput {
  name: string;
  slug?: string;
  description?: string;
  stage: BusinessStage;
  industry: string;
  goals: string[];
  mission_statement?: string;
  primary_currency?: string;
  global_budget_cap?: number;
}

export interface EnterpriseUpdateInput {
  name?: string;
  description?: string;
  stage?: BusinessStage;
  industry?: string;
  goals?: string[];
  mission_statement?: string;
  primary_currency?: string;
  global_budget_cap?: number;
}
