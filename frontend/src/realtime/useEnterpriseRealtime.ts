import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../stores/useAuthStore';
import { EnterpriseRealtimeClient, EventCallback } from './realtimeClient';
import { RealtimeConnectionStatus } from '../types/realtime';

export function useEnterpriseRealtime(enterpriseId?: string) {
  const { token } = useAuthStore();
  const [status, setStatus] = useState<RealtimeConnectionStatus>('DISCONNECTED');
  const clientRef = useRef<EnterpriseRealtimeClient | null>(null);

  useEffect(() => {
    if (!enterpriseId || !token) {
      if (clientRef.current) {
        clientRef.current.disconnect();
        clientRef.current = null;
      }
      setStatus('DISCONNECTED');
      return;
    }

    const client = new EnterpriseRealtimeClient({
      enterpriseId,
      token,
    });

    const unsubStatus = client.onStatusChange((newStatus) => {
      setStatus(newStatus);
    });

    client.connect();
    clientRef.current = client;

    return () => {
      unsubStatus();
      client.disconnect();
      clientRef.current = null;
    };
  }, [enterpriseId, token]);

  const on = (eventType: string, callback: EventCallback) => {
    return clientRef.current?.on(eventType, callback) || (() => {});
  };

  const onAny = (callback: EventCallback) => {
    return clientRef.current?.onAny(callback) || (() => {});
  };

  return {
    client: clientRef.current,
    status,
    on,
    onAny,
  };
}
