import { describe, it, expect, vi, beforeEach } from 'vitest';
import { orchestrationApi } from './orchestrationApi';
import { apiClient } from './client';
import { WorkflowStatusResponse } from '../types/orchestration';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('orchestrationApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockStatus: WorkflowStatusResponse = {
    task_id: 'task-123',
    has_workflow: true,
    status: 'IN_PROGRESS',
    current_node: 'researcher_execute',
    iteration: 1,
    manager_name: 'Julian Vance',
    researcher_name: 'Elena Rostova',
    reviewer_name: 'Marcus Brody',
    review_verdict: 'APPROVED',
    manager_plan: {
      problem_summary: 'Ingestion pipeline specification.',
      operational_subtasks: ['Analyze specs', 'Run benchmarks'],
    },
    research_findings: {
      executive_summary: 'Sub-millisecond ingestion pipeline validated.',
    },
    tool_calls: [
      {
        tool: 'file_reader',
        success: true,
        arguments: { file_path: 'spec.md' },
        output: { status: 'LOADED' },
        duration_ms: 15,
        timestamp: '2026-11-15T00:00:00Z',
      },
    ],
    checkpoint_id: 'chk_12345',
  };

  it('executeOrchestration calls POST /orchestrate with params', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { status: 'COMPLETED' } });
    const result = await orchestrationApi.executeOrchestration('ent-1', 'task-123', {
      max_iterations: 3,
      timeout_seconds: 60,
    });
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/tasks/task-123/orchestrate',
      { max_iterations: 3, timeout_seconds: 60 }
    );
    expect(result.status).toBe('COMPLETED');
  });

  it('resumeOrchestration calls POST /orchestrate/resume with action and notes', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { status: 'COMPLETED' } });
    const result = await orchestrationApi.resumeOrchestration('ent-1', 'task-123', {
      action: 'approve',
      feedback_notes: 'Trajectory approved.',
    });
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/tasks/task-123/orchestrate/resume',
      { action: 'approve', feedback_notes: 'Trajectory approved.' }
    );
    expect(result.status).toBe('COMPLETED');
  });

  it('getOrchestrationStatus calls GET /orchestrate/status', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockStatus });
    const result = await orchestrationApi.getOrchestrationStatus('ent-1', 'task-123');
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/tasks/task-123/orchestrate/status'
    );
    expect(result).toEqual(mockStatus);
    expect(result.has_workflow).toBe(true);
    expect(result.tool_calls?.[0].tool).toBe('file_reader');
  });
});
