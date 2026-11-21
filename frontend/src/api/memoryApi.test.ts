import { describe, it, expect, vi, beforeEach } from 'vitest';
import { memoryApi } from './memoryApi';
import { apiClient } from './client';
import { AgentMemory, WorkingMemoryState } from '../types/memory';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('memoryApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockMemory: AgentMemory = {
    id: 'mem-1',
    enterprise_id: 'ent-1',
    agent_id: 'ag-1',
    memory_type: 'SEMANTIC',
    title: 'Brand Tone Guidelines',
    content: 'Professional, assertive, and factual tone across all external outputs.',
    context_tags: ['branding', 'guidelines'],
    importance_score: 4.5,
    access_level: 'OPERATIONAL',
    metadata_payload: {},
    created_at: '2026-11-15T00:00:00Z',
    updated_at: '2026-11-15T00:00:00Z',
    relevance_score: 2.5,
  };

  const mockWorkingMemory: WorkingMemoryState = {
    task_id: 'task-1',
    agent_id: 'ag-1',
    scratchpad: { step: 1, hypothesis: 'Optimal route via waypoint B' },
    notes: ['Checked topography map'],
    updated_at: '2026-11-15T00:00:00Z',
  };

  it('creates persistent memory', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockMemory });

    const result = await memoryApi.createMemory('ent-1', {
      title: 'Brand Tone Guidelines',
      content: 'Professional, assertive, and factual tone across all external outputs.',
      memory_type: 'SEMANTIC',
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/memories',
      expect.objectContaining({ title: 'Brand Tone Guidelines' })
    );
    expect(result).toEqual(mockMemory);
  });

  it('retrieves contextual memories matching query and tags', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: [mockMemory] });

    const results = await memoryApi.retrieveMemories('ent-1', {
      query: 'branding tone',
      tags: ['branding'],
      limit: 10,
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/memories/retrieve',
      { query: 'branding tone', tags: ['branding'], limit: 10 }
    );
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('mem-1');
  });

  it('manages working memory scratchpad lifecycle', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockWorkingMemory });
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockWorkingMemory });
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: null });

    const getRes = await memoryApi.getWorkingMemory('ent-1', 'task-1', 'ag-1');
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/memories/working/task-1/ag-1'
    );
    expect(getRes?.scratchpad.step).toBe(1);

    const saveRes = await memoryApi.saveWorkingMemory(
      'ent-1',
      'task-1',
      'ag-1',
      { step: 2 },
      ['Note']
    );
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/memories/working/task-1/ag-1',
      { scratchpad: { step: 2 }, notes: ['Note'] }
    );
    expect(saveRes).toEqual(mockWorkingMemory);

    await memoryApi.clearWorkingMemory('ent-1', 'task-1', 'ag-1');
    expect(apiClient.delete).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/memories/working/task-1?agent_id=ag-1'
    );
  });

  it('deletes memory record', async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: null });

    await memoryApi.deleteMemory('ent-1', 'mem-1');
    expect(apiClient.delete).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-1/memories/mem-1'
    );
  });
});
