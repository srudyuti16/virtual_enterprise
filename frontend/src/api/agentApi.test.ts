import { describe, it, expect, vi, beforeEach } from 'vitest';
import { agentApi } from './agentApi';
import { apiClient } from './client';
import { AgentDetail, AgentSummary } from '../types/agent';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('agentApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockAgentSummary: AgentSummary = {
    id: 'agent-1',
    enterprise_id: 'ent-1',
    department_id: 'dept-1',
    department_code: 'CORE_ENG',
    department_name: 'Core Platform Engineering',
    role_id: 'role-1',
    role_title: 'Chief Technology Officer',
    role_level: 'EXECUTIVE',
    supervisor_agent_id: null,
    supervisor_name: null,
    name: 'Julian Vance',
    callsign: 'CTO',
    avatar_url: null,
    status: 'IDLE',
    model_name: 'llama3.1:latest',
    is_active: true,
    created_at: '2026-11-15T00:00:00Z',
    updated_at: '2026-11-15T00:00:00Z',
  };

  const mockAgentDetail: AgentDetail = {
    ...mockAgentSummary,
    supervisor: null,
    subordinates: [],
    system_prompt: 'You are Julian Vance, CTO.',
    llm_provider: 'ollama',
    temperature: 0.7,
    max_tokens: 4096,
    capabilities: ['Architecture'],
    memory_reference: 'agent_123_mem',
    tool_access: {
      allowed_tools: ['file_reader', 'web_search'],
      denied_tools: ['shell_exec'],
    },
    scoped_permissions: {
      approval_threshold_usd: 500,
      max_daily_budget_usd: 1500,
      can_delegate_tasks: true,
      can_hire_subordinates: false,
      requires_founder_approval: true,
      allowed_scopes: ['read_department'],
    },
    kpis: ['99.9% uptime'],
    lifecycle_history: [],
    total_tokens_consumed: 0,
    total_cost_accrued: 0,
    current_task_id: null,
  };

  it('provisions agents from approved org hierarchy', async () => {
    (apiClient.post as any).mockResolvedValue({ data: [mockAgentSummary] });

    const result = await agentApi.provisionAgents('ent-1', {
      default_model: 'llama3.1:latest',
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/agents/provision',
      { default_model: 'llama3.1:latest' }
    );
    expect(result.length).toBe(1);
    expect(result[0].callsign).toBe('CTO');
  });

  it('lists enterprise agents with filters', async () => {
    (apiClient.get as any).mockResolvedValue({ data: [mockAgentSummary] });

    const list = await agentApi.listAgents('ent-1', { status: 'IDLE', level: 'EXECUTIVE' });

    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/agents',
      { params: { status: 'IDLE', level: 'EXECUTIVE' } }
    );
    expect(list.length).toBe(1);
  });

  it('fetches agent detail specifications', async () => {
    (apiClient.get as any).mockResolvedValue({ data: mockAgentDetail });

    const detail = await agentApi.getAgent('ent-1', 'agent-1');

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/enterprises/ent-1/agents/agent-1');
    expect(detail.callsign).toBe('CTO');
    expect(detail.scoped_permissions.approval_threshold_usd).toBe(500);
  });

  it('updates agent configuration and permissions', async () => {
    (apiClient.patch as any).mockResolvedValue({ data: mockAgentDetail });

    const updated = await agentApi.updateAgent('ent-1', 'agent-1', {
      system_prompt: 'New prompt',
    });

    expect(apiClient.patch).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/agents/agent-1',
      { system_prompt: 'New prompt' }
    );
    expect(updated.id).toBe('agent-1');
  });

  it('executes lifecycle transition', async () => {
    const pausedAgent = { ...mockAgentDetail, status: 'PAUSED' as const };
    (apiClient.post as any).mockResolvedValue({ data: pausedAgent });

    const transitioned = await agentApi.transitionLifecycle('ent-1', 'agent-1', {
      action: 'pause',
      reason: 'Testing pause',
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/agents/agent-1/lifecycle',
      { action: 'pause', reason: 'Testing pause' }
    );
    expect(transitioned.status).toBe('PAUSED');
  });
});
