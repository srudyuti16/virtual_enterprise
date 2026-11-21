import { apiClient } from './client';
import {
  AgentMessage,
  MessageCreateRequest,
  MessageScope,
  MessageThreadResponse,
} from '../types/communication';

export const communicationApi = {
  sendMessage: async (
    enterpriseId: string,
    payload: MessageCreateRequest
  ): Promise<AgentMessage> => {
    const res = await apiClient.post<AgentMessage>(
      `/api/v1/enterprises/${enterpriseId}/messages`,
      payload
    );
    return res.data;
  },

  listChannelMessages: async (
    enterpriseId: string,
    options?: {
      scope?: MessageScope;
      departmentId?: string;
      taskId?: string;
      limit?: number;
    }
  ): Promise<AgentMessage[]> => {
    const params = new URLSearchParams();
    if (options?.scope) params.append('scope', options.scope);
    if (options?.departmentId) params.append('department_id', options.departmentId);
    if (options?.taskId) params.append('task_id', options.taskId);
    if (options?.limit) params.append('limit', options.limit.toString());

    const res = await apiClient.get<AgentMessage[]>(
      `/api/v1/enterprises/${enterpriseId}/messages/channel?${params.toString()}`
    );
    return res.data;
  },

  listDirectMessages: async (
    enterpriseId: string,
    participantId: string,
    limit: number = 50
  ): Promise<AgentMessage[]> => {
    const res = await apiClient.get<AgentMessage[]>(
      `/api/v1/enterprises/${enterpriseId}/messages/direct/${participantId}?limit=${limit}`
    );
    return res.data;
  },

  getMessageThread: async (
    enterpriseId: string,
    parentMessageId: string
  ): Promise<MessageThreadResponse> => {
    const res = await apiClient.get<MessageThreadResponse>(
      `/api/v1/enterprises/${enterpriseId}/messages/thread/${parentMessageId}`
    );
    return res.data;
  },

  markMessagesRead: async (
    enterpriseId: string,
    messageIds: string[]
  ): Promise<{ marked_count: number }> => {
    const res = await apiClient.post<{ marked_count: number }>(
      `/api/v1/enterprises/${enterpriseId}/messages/read`,
      { message_ids: messageIds }
    );
    return res.data;
  },
};
