import { RealtimeConnectionStatus, RealtimeEvent, ServerMessage } from '../types/realtime';

export type EventCallback<T = any> = (event: RealtimeEvent<T>) => void;
export type StatusCallback = (status: RealtimeConnectionStatus) => void;

export class EnterpriseRealtimeClient {
  private ws: WebSocket | null = null;
  private enterpriseId: string;
  private token: string;
  private baseUrl: string;

  private status: RealtimeConnectionStatus = 'DISCONNECTED';
  private lastSequenceNumber = 0;
  private processedSequenceNumbers = new Set<number>();
  private processedEventIds = new Set<string>();

  private listeners: Map<string, Set<EventCallback>> = new Map();
  private wildcardListeners: Set<EventCallback> = new Set();
  private statusListeners: Set<StatusCallback> = new Set();

  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectTimer: any = null;
  private pingTimer: any = null;
  private isExplicitlyClosed = false;

  constructor(options: { enterpriseId: string; token: string; baseUrl?: string; initialSequence?: number }) {
    this.enterpriseId = options.enterpriseId;
    this.token = options.token;
    this.baseUrl = options.baseUrl || this.getDefaultWebSocketUrl();
    this.lastSequenceNumber = options.initialSequence || 0;
  }

  private getDefaultWebSocketUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname || 'localhost';
    const port = '8000'; // Default FastAPI backend port
    return `${protocol}//${host}:${port}`;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
      return;
    }

    this.isExplicitlyClosed = false;
    this.setStatus(this.reconnectAttempts === 0 ? 'CONNECTING' : 'RECONNECTING');

    const params = new URLSearchParams({
      token: this.token,
    });
    if (this.lastSequenceNumber > 0) {
      params.set('last_sequence_number', this.lastSequenceNumber.toString());
    }

    const wsUrl = `${this.baseUrl}/ws/enterprises/${this.enterpriseId}?${params.toString()}`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.startPingInterval();
      };

      this.ws.onmessage = (event: MessageEvent) => {
        try {
          const msg: ServerMessage = JSON.parse(event.data);
          this.handleServerMessage(msg);
        } catch (err) {
          console.warn('[RealtimeClient] Error parsing incoming frame:', err);
        }
      };

      this.ws.onerror = (err) => {
        console.warn('[RealtimeClient] WebSocket error:', err);
      };

      this.ws.onclose = (event: CloseEvent) => {
        this.stopPingInterval();
        if (event.code === 4401 || event.code === 4403) {
          console.error(`[RealtimeClient] Auth failed (code ${event.code}): ${event.reason}`);
          this.setStatus('DISCONNECTED');
          return;
        }

        if (!this.isExplicitlyClosed) {
          this.scheduleReconnect();
        } else {
          this.setStatus('DISCONNECTED');
        }
      };
    } catch (err) {
      console.warn('[RealtimeClient] Connection initiation error:', err);
      this.scheduleReconnect();
    }
  }

  private handleServerMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'SUBSCRIBED':
        this.setStatus('CONNECTED');
        if (msg.current_sequence && msg.current_sequence > this.lastSequenceNumber) {
          this.lastSequenceNumber = msg.current_sequence;
        }
        break;

      case 'EVENT':
        if (msg.event) {
          this.handleIncomingEvent(msg.event);
        }
        break;

      case 'REPLAY_START':
        console.info(`[RealtimeClient] Replaying ${msg.count} missed events from sequence ${msg.from_sequence}`);
        break;

      case 'REPLAY_COMPLETE':
        console.info(`[RealtimeClient] Replay complete (${msg.replayed_count} events synced)`);
        break;

      case 'PONG':
        // Heartbeat acknowledged
        break;

      case 'ERROR':
        console.warn(`[RealtimeClient] Server error [${msg.code}]: ${msg.message}`);
        break;
    }
  }

  private handleIncomingEvent(event: RealtimeEvent): void {
    // 1. Duplicate Delivery Check:
    // Drop if we have already processed this exact sequence number or event ID
    if (this.processedSequenceNumbers.has(event.sequence_number) || this.processedEventIds.has(event.id)) {
      return;
    }

    this.processedSequenceNumbers.add(event.sequence_number);
    this.processedEventIds.add(event.id);

    // Keep set bounded to avoid memory leak
    if (this.processedSequenceNumbers.size > 2000) {
      const oldestSeq = Math.min(...Array.from(this.processedSequenceNumbers));
      this.processedSequenceNumbers.delete(oldestSeq);
    }
    if (this.processedEventIds.size > 2000) {
      const firstId = this.processedEventIds.values().next().value;
      if (firstId) this.processedEventIds.delete(firstId);
    }

    // Monotonic sequence progress tracking
    if (event.sequence_number > this.lastSequenceNumber) {
      this.lastSequenceNumber = event.sequence_number;
    }

    // 2. Dispatch to specific type listeners
    const typed = this.listeners.get(event.event_type);
    if (typed) {
      typed.forEach((cb) => {
        try {
          cb(event);
        } catch (e) {
          console.error(`[RealtimeClient] Listener error for ${event.event_type}:`, e);
        }
      });
    }

    // 3. Dispatch to wildcard listeners
    this.wildcardListeners.forEach((cb) => {
      try {
        cb(event);
      } catch (e) {
        console.error('[RealtimeClient] Wildcard listener error:', e);
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.setStatus('DISCONNECTED');
      return;
    }

    this.setStatus('RECONNECTING');
    this.reconnectAttempts += 1;
    // Exponential backoff: 1s, 2s, 4s, 8s, up to 15s
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts - 1), 15000);

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
  }

  private startPingInterval(): void {
    this.stopPingInterval();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'PING' }));
      }
    }, 25000);
  }

  private stopPingInterval(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private setStatus(newStatus: RealtimeConnectionStatus): void {
    if (this.status !== newStatus) {
      this.status = newStatus;
      this.statusListeners.forEach((cb) => cb(newStatus));
    }
  }

  public getStatus(): RealtimeConnectionStatus {
    return this.status;
  }

  public getLastSequenceNumber(): number {
    return this.lastSequenceNumber;
  }

  public on<T = any>(eventType: string, callback: EventCallback<T>): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)!.add(callback);
    return () => this.off(eventType, callback);
  }

  public off(eventType: string, callback: EventCallback): void {
    const list = this.listeners.get(eventType);
    if (list) {
      list.delete(callback);
      if (list.size === 0) this.listeners.delete(eventType);
    }
  }

  public onAny(callback: EventCallback): () => void {
    this.wildcardListeners.add(callback);
    return () => {
      this.wildcardListeners.delete(callback);
    };
  }

  public onStatusChange(callback: StatusCallback): () => void {
    this.statusListeners.add(callback);
    callback(this.status);
    return () => {
      this.statusListeners.delete(callback);
    };
  }

  public disconnect(): void {
    this.isExplicitlyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPingInterval();
    if (this.ws) {
      this.ws.close(1000, 'Client closed connection');
      this.ws = null;
    }
    this.setStatus('DISCONNECTED');
  }
}
