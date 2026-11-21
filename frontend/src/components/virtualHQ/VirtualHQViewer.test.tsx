import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { VirtualHQViewer } from './VirtualHQViewer';
import { virtualHqApi } from '../../api/virtualHqApi';

vi.mock('../../api/virtualHqApi');
vi.mock('../../virtualHQ/HQGame', () => ({
  createHQGame: vi.fn(() => ({
    destroy: vi.fn(),
    scene: {
      getScene: vi.fn(() => ({
        zoomIn: vi.fn(),
        zoomOut: vi.fn(),
        resetView: vi.fn(),
        focusRoom: vi.fn(),
        updateHQData: vi.fn(),
        animateAgentMovement: vi.fn((_id, _x, _y, cb) => cb && cb()),
      })),
    },
  })),
}));

const mockHQState = {
  enterprise_id: 'ent-123',
  enterprise_name: 'Isometric Enterprises',
  rooms: [
    {
      id: 'room_boardroom',
      name: 'Executive Boardroom',
      room_type: 'BOARDROOM' as const,
      grid_x: 11,
      grid_y: 2,
      width: 8,
      height: 6,
      color_hex: '#4F46E5',
      door_grid_x: 15,
      door_grid_y: 7,
    },
    {
      id: 'room_dept_eng',
      name: 'Engineering Wing',
      room_type: 'DEPARTMENT_OFFICE' as const,
      department_code: 'ENG',
      department_name: 'Engineering',
      grid_x: 2,
      grid_y: 2,
      width: 8,
      height: 6,
      color_hex: '#2563EB',
      door_grid_x: 9,
      door_grid_y: 5,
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
      assigned_agent_name: 'Lead Architect',
    },
  ],
  agents: [
    {
      agent_id: 'agent-1',
      name: 'Alex Vance',
      callsign: 'ENG-LEAD',
      role_title: 'Lead Architect',
      role_level: 'MANAGEMENT',
      status: 'ACTIVE',
      department_id: 'dept-1',
      department_code: 'ENG',
      department_name: 'Engineering',
      room_id: 'room_dept_eng',
      grid_x: 4,
      grid_y: 4,
      is_moving: false,
      current_task_id: 'task-100',
      current_task_title: 'Implement Core Microservices',
      current_task_status: 'IN_PROGRESS',
    },
  ],
};

describe('VirtualHQViewer Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders virtual headquarters layout and quick-jump room buttons', async () => {
    vi.mocked(virtualHqApi.getHQState).mockResolvedValueOnce(mockHQState);

    render(<VirtualHQViewer enterpriseId="ent-123" enterpriseName="Isometric Enterprises" />);

    // Header title and subtext
    expect(screen.getByText('Virtual Headquarters')).toBeInTheDocument();
    expect(screen.getByText('2D Isometric Office')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Executive Boardroom')).toBeInTheDocument();
      expect(screen.getByText('Engineering Wing')).toBeInTheDocument();
    });
  });

  it('displays error notice when API call fails', async () => {
    vi.mocked(virtualHqApi.getHQState).mockRejectedValueOnce({
      response: { data: { detail: 'Enterprise layout not generated yet.' } },
    });

    render(<VirtualHQViewer enterpriseId="ent-123" />);

    await waitFor(() => {
      expect(screen.getByText('Enterprise layout not generated yet.')).toBeInTheDocument();
    });
  });

  it('allows clicking room pills to inspect room details', async () => {
    vi.mocked(virtualHqApi.getHQState).mockResolvedValueOnce(mockHQState);

    render(<VirtualHQViewer enterpriseId="ent-123" />);

    await waitFor(() => {
      expect(screen.getByText('Executive Boardroom')).toBeInTheDocument();
    });

    // Click room pill
    fireEvent.click(screen.getByText('Executive Boardroom'));

    await waitFor(() => {
      expect(screen.getByText('Room Details')).toBeInTheDocument();
      expect(screen.getByText('8 × 6 tiles')).toBeInTheDocument();
    });
  });
});
