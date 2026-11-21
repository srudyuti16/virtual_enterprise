export interface HQRoom {
  id: string;
  name: string;
  room_type: 'BOARDROOM' | 'DEPARTMENT_OFFICE' | 'RECEPTION' | 'BREAKOUT';
  department_code?: string | null;
  department_name?: string | null;
  grid_x: number;
  grid_y: number;
  width: number;
  height: number;
  color_hex: string;
  door_grid_x: number;
  door_grid_y: number;
}

export interface HQWorkstation {
  id: string;
  room_id: string;
  department_code?: string | null;
  desk_index: number;
  grid_x: number;
  grid_y: number;
  assigned_agent_id?: string | null;
  assigned_agent_name?: string | null;
}

export interface HQAgentLocation {
  agent_id: string;
  name: string;
  callsign: string;
  role_title: string;
  role_level: string;
  status: 'IDLE' | 'ACTIVE' | 'REASONING' | 'AWAITING_APPROVAL' | 'PAUSED' | 'TERMINATED' | string;
  department_id?: string | null;
  department_code?: string | null;
  department_name?: string | null;
  room_id: string;
  grid_x: number;
  grid_y: number;
  is_moving: boolean;
  current_task_id?: string | null;
  current_task_title?: string | null;
  current_task_status?: string | null;
  avatar_url?: string | null;
  sprite_config?: Record<string, any>;
}

export interface VirtualHQStateResponse {
  enterprise_id: string;
  enterprise_name: string;
  rooms: HQRoom[];
  workstations: HQWorkstation[];
  agents: HQAgentLocation[];
}

export interface AgentMoveRequest {
  target_room_id: string;
}

export interface AgentMoveResponse {
  agent_id: string;
  target_room_id: string;
  target_grid_x: number;
  target_grid_y: number;
  status: string;
}
