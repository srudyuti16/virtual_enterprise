import { apiClient } from './client';
import {
  WorkflowExecuteRequest,
  WorkflowResumeRequest,
  WorkflowStatusResponse,
} from '../types/orchestration';

export const orchestrationApi = {
  async executeOrchestration(
    enterpriseId: string,
    taskId: string,
    params?: WorkflowExecuteRequest
  ): Promise<any> {
    const response = await apiClient.post(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}/orchestrate`,
      params || {}
    );
    return response.data;
  },

  async resumeOrchestration(
    enterpriseId: string,
    taskId: string,
    data: WorkflowResumeRequest
  ): Promise<any> {
    const response = await apiClient.post(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}/orchestrate/resume`,
      data
    );
    return response.data;
  },

  async getOrchestrationStatus(
    enterpriseId: string,
    taskId: string
  ): Promise<WorkflowStatusResponse> {
    const response = await apiClient.get<WorkflowStatusResponse>(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}/orchestrate/status`
    );
    return response.data;
  },
};
