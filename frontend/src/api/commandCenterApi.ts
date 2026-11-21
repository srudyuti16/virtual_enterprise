import { apiClient } from './client';
import {
  ApprovalDecisionRequest,
  ExecutiveOverviewResponse,
  PendingApprovalItem,
  StructuredExecutiveAction,
} from '../types/commandCenter';

export const commandCenterApi = {
  getOverview: async (enterpriseId: string): Promise<ExecutiveOverviewResponse> => {
    const res = await apiClient.get<ExecutiveOverviewResponse>(
      `/api/v1/enterprises/${enterpriseId}/command-center/overview`
    );
    return res.data;
  },

  getApprovals: async (enterpriseId: string): Promise<PendingApprovalItem[]> => {
    const res = await apiClient.get<PendingApprovalItem[]>(
      `/api/v1/enterprises/${enterpriseId}/command-center/approvals`
    );
    return res.data;
  },

  decideApproval: async (
    enterpriseId: string,
    approvalId: string,
    payload: ApprovalDecisionRequest
  ): Promise<Record<string, any>> => {
    const res = await apiClient.post<Record<string, any>>(
      `/api/v1/enterprises/${enterpriseId}/command-center/approvals/${approvalId}/decide`,
      payload
    );
    return res.data;
  },

  toggleCompanyPause: async (
    enterpriseId: string,
    pause: boolean,
    reason?: string
  ): Promise<Record<string, any>> => {
    const res = await apiClient.post<Record<string, any>>(
      `/api/v1/enterprises/${enterpriseId}/command-center/pause`,
      { pause, reason }
    );
    return res.data;
  },

  parseCommand: async (
    enterpriseId: string,
    instruction: string,
    executeImmediately: boolean = false
  ): Promise<StructuredExecutiveAction> => {
    const res = await apiClient.post<StructuredExecutiveAction>(
      `/api/v1/enterprises/${enterpriseId}/command-center/command/parse`,
      { instruction, execute_immediately: executeImmediately }
    );
    return res.data;
  },

  executeCommand: async (
    enterpriseId: string,
    action: StructuredExecutiveAction
  ): Promise<StructuredExecutiveAction> => {
    const res = await apiClient.post<StructuredExecutiveAction>(
      `/api/v1/enterprises/${enterpriseId}/command-center/command/execute`,
      { action }
    );
    return res.data;
  },
};
