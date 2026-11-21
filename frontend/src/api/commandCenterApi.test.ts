import { describe, it, expect, vi, beforeEach } from 'vitest';
import { commandCenterApi } from './commandCenterApi';
import { apiClient } from './client';
import {
  ExecutiveOverviewResponse,
  PendingApprovalItem,
  StructuredExecutiveAction,
} from '../types/commandCenter';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('commandCenterApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockOverview: ExecutiveOverviewResponse = {
    enterprise_id: 'ent-1',
    enterprise_name: 'OmniCorp',
    stage: 'GROWTH',
    business_health: {
      overall_score: 88.5,
      health_status: 'EXCELLENT',
      system_operational_state: 'ACTIVE',
      task_completion_rate: 75.0,
      tasks_total: 12,
      tasks_completed: 9,
      tasks_in_progress: 2,
      tasks_blocked: 1,
      tasks_under_review: 1,
      budget_allocated: 200000,
      budget_spent: 45000,
      budget_utilization_rate: 22.5,
      active_agents_count: 8,
      total_agents_count: 8,
    },
    workforce_statistics: {
      total_agents: 8,
      active_agents: 8,
      paused_agents: 0,
      failed_agents: 0,
      by_department: [],
      by_level: { EXECUTIVE: 2, OPERATIONAL: 6 },
      by_status: { IDLE: 8 },
    },
    project_progress: [],
    department_performance: [],
    pending_approvals_count: 1,
    recent_activity: [],
  };

  const mockApproval: PendingApprovalItem = {
    id: 'appr-1',
    approval_type: 'TASK_DELIVERABLE_REVIEW',
    title: 'Review Deliverable: Financial Model',
    description: 'Autonomous financial forecast ready for founder review.',
    priority: 'HIGH',
    requested_by: 'Julian Vance (CFO)',
    agent_id: 'ag-1',
    task_id: 'task-1',
    proposed_payload: { irr: 0.35 },
    created_at: '2026-11-15T00:00:00Z',
  };

  it('fetches authentic executive overview', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockOverview });

    const data = await commandCenterApi.getOverview('ent-1');
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/command-center/overview'
    );
    expect(data.business_health.overall_score).toBe(88.5);
    expect(data.business_health.health_status).toBe('EXCELLENT');
  });

  it('fetches pending approvals and applies decisions', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [mockApproval] });
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { decision: 'APPROVE', status: 'COMPLETED' },
    });

    const list = await commandCenterApi.getApprovals('ent-1');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('appr-1');

    const decision = await commandCenterApi.decideApproval('ent-1', 'appr-1', {
      decision: 'APPROVE',
      comment: 'Approved for Q4 deployment.',
    });
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/command-center/approvals/appr-1/decide',
      { decision: 'APPROVE', comment: 'Approved for Q4 deployment.' }
    );
    expect(decision.decision).toBe('APPROVE');
  });

  it('toggles company-wide pause controls', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { is_paused: true, operational_state: 'PAUSED_BY_FOUNDER' },
    });

    const res = await commandCenterApi.toggleCompanyPause('ent-1', true, 'Emergency review');
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/command-center/pause',
      { pause: true, reason: 'Emergency review' }
    );
    expect(res.is_paused).toBe(true);
  });

  it('parses and executes natural language commands', async () => {
    const mockAction: StructuredExecutiveAction = {
      action_type: 'CREATE_PROJECT',
      parameters: { name: 'Alpha Mission' },
      explanation: 'Create project Alpha Mission',
      requires_confirmation: false,
      executed: false,
    };

    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockAction });

    const parsed = await commandCenterApi.parseCommand('ent-1', 'Create project Alpha Mission');
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/command-center/command/parse',
      { instruction: 'Create project Alpha Mission', execute_immediately: false }
    );
    expect(parsed.action_type).toBe('CREATE_PROJECT');

    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { ...mockAction, executed: true, execution_result: { project_id: 'p-1' } },
    });
    const exec = await commandCenterApi.executeCommand('ent-1', parsed);
    expect(exec.executed).toBe(true);
  });
});
