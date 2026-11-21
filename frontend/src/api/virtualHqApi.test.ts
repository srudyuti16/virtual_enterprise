import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiClient } from './client';
import { virtualHqApi } from './virtualHqApi';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('virtualHqApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches virtual HQ state for an enterprise', async () => {
    const mockState = {
      enterprise_id: 'ent-123',
      enterprise_name: 'Isometric Enterprises',
      rooms: [
        {
          id: 'room_boardroom',
          name: 'Executive Boardroom',
          room_type: 'BOARDROOM',
          grid_x: 11,
          grid_y: 2,
          width: 8,
          height: 6,
          color_hex: '#4F46E5',
          door_grid_x: 15,
          door_grid_y: 7,
        },
      ],
      workstations: [
        {
          id: 'ws_eng_0',
          room_id: 'room_dept_eng',
          desk_index: 0,
          grid_x: 4,
          grid_y: 4,
          assigned_agent_id: 'agent-1',
          assigned_agent_name: 'Lead Engineer',
        },
      ],
      agents: [
        {
          agent_id: 'agent-1',
          name: 'Lead Engineer',
          callsign: 'ENG-LEAD',
          role_title: 'Lead Architect',
          role_level: 'MANAGEMENT',
          status: 'ACTIVE',
          room_id: 'room_dept_eng',
          grid_x: 4,
          grid_y: 4,
          is_moving: false,
        },
      ],
    };

    (apiClient.get as any).mockResolvedValueOnce({ data: mockState });

    const result = await virtualHqApi.getHQState('ent-123');

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/enterprises/ent-123/virtual-hq');
    expect(result.enterprise_name).toBe('Isometric Enterprises');
    expect(result.rooms.length).toBe(1);
    expect(result.agents[0].callsign).toBe('ENG-LEAD');
  });

  it('commands an agent to move to a target room', async () => {
    const mockMoveResp = {
      agent_id: 'agent-1',
      target_room_id: 'room_boardroom',
      target_grid_x: 14,
      target_grid_y: 4,
      status: 'MOVING',
    };

    (apiClient.post as any).mockResolvedValueOnce({ data: mockMoveResp });

    const result = await virtualHqApi.moveAgent('ent-123', 'agent-1', 'room_boardroom');

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-123/virtual-hq/agents/agent-1/move',
      { target_room_id: 'room_boardroom' }
    );
    expect(result.status).toBe('MOVING');
    expect(result.target_grid_x).toBe(14);
  });
});
