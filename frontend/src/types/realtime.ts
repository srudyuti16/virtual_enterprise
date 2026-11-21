export interface RealtimeEvent<T = any> {
  id: string;
  enterprise_id: string;
  sequence_number: number;
  event_type: string;
  entity_type: string;
  entity_id?: string | null;
  actor_type: string;
  actor_id?: string | null;
  payload: T;
  correlation_id?: string | null;
  created_at: string;
}

export interface ReplayEventsResponse {
  enterprise_id: string;
  from_sequence: number;
  to_sequence: number;
  count: number;
  events: RealtimeEvent[];
}

export type RealtimeConnectionStatus = 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';

export interface ServerMessage {
  type: 'EVENT' | 'SUBSCRIBED' | 'PONG' | 'REPLAY_START' | 'REPLAY_COMPLETE' | 'ERROR';
  event?: RealtimeEvent;
  enterprise_id?: string;
  current_sequence?: number;
  from_sequence?: number;
  to_sequence?: number;
  count?: number;
  replayed_count?: number;
  code?: string;
  message?: string;
}
