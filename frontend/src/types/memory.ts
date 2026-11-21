export type MemoryType = 'WORKING' | 'EPISODIC' | 'SEMANTIC';

export type MemoryAccessLevel = 'OPERATIONAL' | 'MANAGERIAL' | 'EXECUTIVE';

export interface AgentMemory {
  id: string;
  enterprise_id: string;
  agent_id?: string | null;
  memory_type: MemoryType;
  source_task_id?: string | null;
  title: string;
  content: string;
  context_tags: string[];
  importance_score: number;
  access_level: MemoryAccessLevel;
  metadata_payload: Record<string, any>;
  created_at: string;
  updated_at: string;
  relevance_score?: number;
}

export interface MemoryCreateRequest {
  agent_id?: string | null;
  memory_type?: MemoryType;
  source_task_id?: string | null;
  title: string;
  content: string;
  context_tags?: string[];
  importance_score?: number;
  access_level?: MemoryAccessLevel;
  metadata_payload?: Record<string, any>;
}

export interface MemorySearchRequest {
  query?: string;
  tags?: string[];
  memory_type?: MemoryType;
  agent_id?: string;
  max_access_level?: MemoryAccessLevel;
  limit?: number;
}

export interface WorkingMemoryState {
  task_id: string;
  agent_id: string;
  scratchpad: Record<string, any>;
  notes: string[];
  updated_at: string;
}
