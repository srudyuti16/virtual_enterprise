import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EnterpriseRealtimeClient } from './realtimeClient';

// Mock WebSocket
class MockWebSocket {
  public static instances: MockWebSocket[] = [];
  public url: string;
  public readyState: number = WebSocket.CONNECTING;
  public onopen: (() => void) | null = null;
  public onmessage: ((event: { data: string }) => void) | null = null;
  public onerror: ((err: any) => void) | null = null;
  public onclose: ((event: { code: number; reason: string }) => void) | null = null;

  public sentMessages: string[] = [];

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
    setTimeout(() => {
      this.readyState = WebSocket.OPEN;
      if (this.onopen) this.onopen();
    }, 10);
  }

  send(data: string) {
    this.sentMessages.push(data);
  }

  close(code: number = 1000, reason: string = 'Normal') {
    this.readyState = WebSocket.CLOSED;
    if (this.onclose) this.onclose({ code, reason });
  }

  simulateMessage(data: any) {
    if (this.onmessage) {
      this.onmessage({ data: JSON.stringify(data) });
    }
  }
}

describe('EnterpriseRealtimeClient', () => {
  let originalWebSocket: any;

  beforeEach(() => {
    MockWebSocket.instances = [];
    originalWebSocket = (globalThis as any).WebSocket;
    (globalThis as any).WebSocket = MockWebSocket;
  });

  afterEach(() => {
    (globalThis as any).WebSocket = originalWebSocket;
    vi.clearAllMocks();
  });

  it('connects to WebSocket endpoint with token and enterpriseId', async () => {
    const client = new EnterpriseRealtimeClient({
      enterpriseId: 'ent-123',
      token: 'jwt.token.abc',
      baseUrl: 'ws://localhost:8000',
    });

    client.connect();

    expect(MockWebSocket.instances.length).toBe(1);
    const ws = MockWebSocket.instances[0];
    expect(ws.url).toContain('/ws/enterprises/ent-123');
    expect(ws.url).toContain('token=jwt.token.abc');

    client.disconnect();
  });

  it('dispatches incoming events to registered listeners and tracks sequence numbers', async () => {
    const client = new EnterpriseRealtimeClient({
      enterpriseId: 'ent-123',
      token: 'jwt.token.abc',
      baseUrl: 'ws://localhost:8000',
    });

    const statusHandler = vi.fn();
    const agentMovedHandler = vi.fn();
    const wildcardHandler = vi.fn();

    client.on('AGENT_MOVED', agentMovedHandler);
    client.onAny(wildcardHandler);
    client.onStatusChange(statusHandler);

    client.connect();
    const ws = MockWebSocket.instances[0];

    // Simulate SUBSCRIBED
    ws.simulateMessage({
      type: 'SUBSCRIBED',
      enterprise_id: 'ent-123',
      current_sequence: 10,
    });

    expect(client.getStatus()).toBe('CONNECTED');
    expect(client.getLastSequenceNumber()).toBe(10);

    // Simulate AGENT_MOVED event
    const eventPayload = {
      type: 'EVENT',
      event: {
        id: 'ev-1',
        enterprise_id: 'ent-123',
        sequence_number: 11,
        event_type: 'AGENT_MOVED',
        entity_type: 'AGENT',
        entity_id: 'agent-1',
        actor_type: 'CEO',
        payload: { target_room_id: 'room_boardroom' },
        created_at: new Date().toISOString(),
      },
    };

    ws.simulateMessage(eventPayload);

    expect(agentMovedHandler).toHaveBeenCalledTimes(1);
    expect(wildcardHandler).toHaveBeenCalledTimes(1);
    expect(client.getLastSequenceNumber()).toBe(11);

    client.disconnect();
  });

  it('filters out duplicate delivery with same sequence number or event ID', async () => {
    const client = new EnterpriseRealtimeClient({
      enterpriseId: 'ent-123',
      token: 'jwt.token.abc',
      baseUrl: 'ws://localhost:8000',
    });

    const handler = vi.fn();
    client.on('TASK_UPDATED', handler);

    client.connect();
    const ws = MockWebSocket.instances[0];

    const duplicateEvent = {
      type: 'EVENT',
      event: {
        id: 'ev-dup-1',
        enterprise_id: 'ent-123',
        sequence_number: 15,
        event_type: 'TASK_UPDATED',
        entity_type: 'TASK',
        actor_type: 'CEO',
        payload: { status: 'COMPLETED' },
        created_at: new Date().toISOString(),
      },
    };

    // Receive first time
    ws.simulateMessage(duplicateEvent);
    expect(handler).toHaveBeenCalledTimes(1);

    // Receive duplicate (same sequence_number 15 and id ev-dup-1)
    ws.simulateMessage(duplicateEvent);
    expect(handler).toHaveBeenCalledTimes(1); // Dropped!

    client.disconnect();
  });

  it('reconnects with last_sequence_number to enable server-side replay', async () => {
    const client = new EnterpriseRealtimeClient({
      enterpriseId: 'ent-123',
      token: 'jwt.token.abc',
      baseUrl: 'ws://localhost:8000',
      initialSequence: 42,
    });

    client.connect();
    const ws = MockWebSocket.instances[0];
    expect(ws.url).toContain('last_sequence_number=42');

    client.disconnect();
  });
});
