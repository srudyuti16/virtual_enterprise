import { apiClient } from './client';

export interface DatabaseHealth {
  status: 'connected' | 'disconnected';
  latency_ms: number;
  error?: string | null;
}

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded';
  app: string;
  version: string;
  environment: string;
  database: DatabaseHealth;
  timestamp: string;
}

export const fetchHealthCheck = async (): Promise<HealthCheckResponse> => {
  const response = await apiClient.get<HealthCheckResponse>('/api/health');
  return response.data;
};
