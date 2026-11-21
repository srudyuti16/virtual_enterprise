import { apiClient } from './client';
import {
  AgentMemory,
  MemoryCreateRequest,
  MemorySearchRequest,
  WorkingMemoryState,
} from '../types/memory';

export const memoryApi = {
  createMemory: async (
    enterpriseId: string,
    payload: MemoryCreateRequest
  ): Promise<AgentMemory> => {
    const res = await apiClient.post<AgentMemory>(
      `/api/v1/enterprises/${enterpriseId}/memories`,
      payload
    );
    return res.data;
  },

  getMemory: async (
    enterpriseId: string,
    memoryId: string
  ): Promise<AgentMemory> => {
    const res = await apiClient.get<AgentMemory>(
      `/api/v1/enterprises/${enterpriseId}/memories/${memoryId}`
    );
    return res.data;
  },

  retrieveMemories: async (
    enterpriseId: string,
    payload: MemorySearchRequest
  ): Promise<AgentMemory[]> => {
    const res = await apiClient.post<AgentMemory[]>(
      `/api/v1/enterprises/${enterpriseId}/memories/retrieve`,
      payload
    );
    return res.data;
  },

  deleteMemory: async (
    enterpriseId: string,
    memoryId: string
  ): Promise<void> => {
    await apiClient.delete(
      `/api/v1/enterprises/${enterpriseId}/memories/${memoryId}`
    );
  },

  getWorkingMemory: async (
    enterpriseId: string,
    taskId: string,
    agentId: string
  ): Promise<WorkingMemoryState | null> => {
    const res = await apiClient.get<WorkingMemoryState | null>(
      `/api/v1/enterprises/${enterpriseId}/memories/working/${taskId}/${agentId}`
    );
    return res.data;
  },

  saveWorkingMemory: async (
    enterpriseId: string,
    taskId: string,
    agentId: string,
    scratchpad: Record<string, any>,
    notes: string[] = []
  ): Promise<WorkingMemoryState> => {
    const res = await apiClient.post<WorkingMemoryState>(
      `/api/v1/enterprises/${enterpriseId}/memories/working/${taskId}/${agentId}`,
      { scratchpad, notes }
    );
    return res.data;
  },

  clearWorkingMemory: async (
    enterpriseId: string,
    taskId: string,
    agentId?: string
  ): Promise<void> => {
    const query = agentId ? `?agent_id=${agentId}` : '';
    await apiClient.delete(
      `/api/v1/enterprises/${enterpriseId}/memories/working/${taskId}${query}`
    );
  },
};
