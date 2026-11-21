export type ActorType = 'CEO' | 'AGENT' | 'SYSTEM';

export type MessageScope = 'DIRECT' | 'DEPARTMENT' | 'TASK_THREAD' | 'ENTERPRISE_BROADCAST';

export interface AgentMessage {
  id: string;
  enterprise_id: string;
  task_id?: string | null;
  department_id?: string | null;
  scope: MessageScope;
  sender_type: ActorType;
  sender_id: string;
  sender_name?: string | null;
  recipient_type?: ActorType | null;
  recipient_id?: string | null;
  recipient_name?: string | null;
  content: string;
  structured_data: Record<string, any>;
  is_read: boolean;
  read_at?: string | null;
  parent_message_id?: string | null;
  created_at: string;
}

export interface MessageCreateRequest {
  task_id?: string | null;
  department_id?: string | null;
  scope?: MessageScope;
  recipient_type?: ActorType | null;
  recipient_id?: string | null;
  content: string;
  structured_data?: Record<string, any>;
  parent_message_id?: string | null;
}

export interface MessageThreadResponse {
  parent: AgentMessage;
  replies: AgentMessage[];
}
