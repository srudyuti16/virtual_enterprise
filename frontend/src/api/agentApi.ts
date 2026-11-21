import { apiClient } from './client';
import {
  AgentCreateRequest,
  AgentDetail,
  AgentLifecycleTransitionRequest,
  AgentProvisionRequest,
  AgentRuntimeConfig,
  AgentSummary,
  AgentSupervisorBrief,
  AgentUpdateRequest,
} from '../types/agent';

export const agentApi = {
  async provisionAgents(
    enterpriseId: string,
    data?: AgentProvisionRequest
  ): Promise<AgentSummary[]> {
    const response = await apiClient.post<AgentSummary[]>(
      `/api/v1/enterprises/${enterpriseId}/agents/provision`,
      data || {}
    );
    return response.data;
  },

  async listAgents(
    enterpriseId: string,
    params?: {
      department_id?: string;
      status?: string;
      level?: string;
      search?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<AgentSummary[]> {
    const response = await apiClient.get<AgentSummary[]>(
      `/api/v1/enterprises/${enterpriseId}/agents`,
      { params }
    );
    return response.data;
  },

  async getAgent(enterpriseId: string, agentId: string): Promise<AgentDetail> {
    const response = await apiClient.get<AgentDetail>(
      `/api/v1/enterprises/${enterpriseId}/agents/${agentId}`
    );
    return response.data;
  },

  async createAgent(
    enterpriseId: string,
    data: AgentCreateRequest
  ): Promise<AgentDetail> {
    const response = await apiClient.post<AgentDetail>(
      `/api/v1/enterprises/${enterpriseId}/agents`,
      data
    );
    return response.data;
  },

  async updateAgent(
    enterpriseId: string,
    agentId: string,
    data: AgentUpdateRequest
  ): Promise<AgentDetail> {
    const response = await apiClient.patch<AgentDetail>(
      `/api/v1/enterprises/${enterpriseId}/agents/${agentId}`,
      data
    );
    return response.data;
  },

  async transitionLifecycle(
    enterpriseId: string,
    agentId: string,
    data: AgentLifecycleTransitionRequest
  ): Promise<AgentDetail> {
    const response = await apiClient.post<AgentDetail>(
      `/api/v1/enterprises/${enterpriseId}/agents/${agentId}/lifecycle`,
      data
    );
    return response.data;
  },

  async getRuntimeConfig(
    enterpriseId: string,
    agentId: string
  ): Promise<AgentRuntimeConfig> {
    const response = await apiClient.get<AgentRuntimeConfig>(
      `/api/v1/enterprises/${enterpriseId}/agents/${agentId}/runtime-config`
    );
    return response.data;
  },

  async getSupervisorChain(
    enterpriseId: string,
    agentId: string
  ): Promise<AgentSupervisorBrief[]> {
    const response = await apiClient.get<AgentSupervisorBrief[]>(
      `/api/v1/enterprises/${enterpriseId}/agents/${agentId}/supervisors`
    );
    return response.data;
  },
};
