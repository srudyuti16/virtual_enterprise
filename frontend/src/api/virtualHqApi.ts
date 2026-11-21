import { apiClient } from './client';
import {
  VirtualHQStateResponse,
  AgentMoveResponse,
} from '../types/virtualHq';

export const virtualHqApi = {
  getHQState: async (enterpriseId: string): Promise<VirtualHQStateResponse> => {
    const res = await apiClient.get<VirtualHQStateResponse>(
      `/api/v1/enterprises/${enterpriseId}/virtual-hq`
    );
    return res.data;
  },

  moveAgent: async (
    enterpriseId: string,
    agentId: string,
    targetRoomId: string
  ): Promise<AgentMoveResponse> => {
    const res = await apiClient.post<AgentMoveResponse>(
      `/api/v1/enterprises/${enterpriseId}/virtual-hq/agents/${agentId}/move`,
      { target_room_id: targetRoomId }
    );
    return res.data;
  },
};
