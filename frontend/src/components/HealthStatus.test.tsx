import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { HealthStatus } from './HealthStatus';
import * as healthApi from '../api/health';

vi.mock('../api/health');

describe('HealthStatus Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders healthy backend status when API call succeeds', async () => {
    const mockSuccessResponse: healthApi.HealthCheckResponse = {
      status: 'healthy',
      app: 'Virtual Enterprise OS',
      version: '0.1.0',
      environment: 'development',
      database: {
        status: 'connected',
        latency_ms: 1.45,
        error: null,
      },
      timestamp: '2026-11-15T20:00:00.000Z',
    };

    vi.spyOn(healthApi, 'fetchHealthCheck').mockResolvedValue(mockSuccessResponse);

    render(<HealthStatus />);

    await waitFor(() => {
      expect(screen.getByText('System Operational')).toBeInTheDocument();
    });

    expect(screen.getByText('Virtual Enterprise OS v0.1.0')).toBeInTheDocument();
    expect(screen.getByText('Connected (Pool Active)')).toBeInTheDocument();
    expect(screen.getByText('1.45 ms')).toBeInTheDocument();
  });

  it('renders unreachable badge when API call fails', async () => {
    vi.spyOn(healthApi, 'fetchHealthCheck').mockRejectedValue(new Error('Network connection refused'));

    render(<HealthStatus />);

    await waitFor(() => {
      expect(screen.getByText('Backend Unreachable')).toBeInTheDocument();
    });

    expect(screen.getByText('Offline')).toBeInTheDocument();
    expect(screen.getByText('Disconnected')).toBeInTheDocument();
    expect(screen.getByText(/Network connection refused/)).toBeInTheDocument();
  });
});
