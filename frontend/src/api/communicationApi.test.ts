import { describe, it, expect, vi, beforeEach } from 'vitest';
import { communicationApi } from './communicationApi';
import { apiClient } from './client';
import { AgentMessage, MessageThreadResponse } from '../types/communication';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('communicationApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockMessage: AgentMessage = {
    id: 'msg-1',
    enterprise_id: 'ent-1',
    scope: 'DIRECT',
    sender_type: 'CEO',
    sender_id: 'user-1',
    sender_name: 'Dr. Taylor',
    recipient_type: 'AGENT',
    recipient_id: 'agent-1',
    recipient_name: 'Julian Vance (CTO)',
    content: 'Please submit the revised engineering roadmap.',
    structured_data: {},
    is_read: false,
    created_at: '2026-11-15T00:00:00Z',
  };

  it('sends direct message to agent', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockMessage });

    const result = await communicationApi.sendMessage('ent-1', {
      scope: 'DIRECT',
      recipient_type: 'AGENT',
      recipient_id: 'agent-1',
      content: 'Please submit the revised engineering roadmap.',
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/messages',
      expect.objectContaining({
        scope: 'DIRECT',
        recipient_id: 'agent-1',
      })
    );
    expect(result).toEqual(mockMessage);
  });

  it('lists channel and direct messages', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [mockMessage] });

    const directMsgs = await communicationApi.listDirectMessages('ent-1', 'agent-1', 25);
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/messages/direct/agent-1?limit=25'
    );
    expect(directMsgs).toHaveLength(1);

    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [mockMessage] });
    const channelMsgs = await communicationApi.listChannelMessages('ent-1', {
      scope: 'DEPARTMENT',
      departmentId: 'dept-1',
      limit: 50,
    });
    expect(apiClient.get).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/enterprises/ent-1/messages/channel?')
    );
    expect(channelMsgs).toHaveLength(1);
  });

  it('retrieves message thread and replies', async () => {
    const threadMock: MessageThreadResponse = {
      parent: mockMessage,
      replies: [
        {
          ...mockMessage,
          id: 'msg-2',
          parent_message_id: 'msg-1',
          sender_type: 'AGENT',
          content: 'Roadmap uploaded and ready for evaluation.',
        },
      ],
    };

    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: threadMock });

    const thread = await communicationApi.getMessageThread('ent-1', 'msg-1');
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/messages/thread/msg-1'
    );
    expect(thread.parent.id).toBe('msg-1');
    expect(thread.replies).toHaveLength(1);
  });

  it('marks messages as read', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { marked_count: 2 } });

    const res = await communicationApi.markMessagesRead('ent-1', ['msg-1', 'msg-2']);
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/messages/read',
      { message_ids: ['msg-1', 'msg-2'] }
    );
    expect(res.marked_count).toBe(2);
  });
});
