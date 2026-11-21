import { describe, it, expect, vi, beforeEach } from 'vitest';
import { organizationApi } from './organizationApi';
import { apiClient } from './client';
import { OrganizationHierarchyResponse } from '../types/organization';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('organizationApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockOrgResponse: OrganizationHierarchyResponse = {
    id: 'org-123',
    enterprise_id: 'ent-456',
    blueprint_id: 'blue-789',
    version: 1,
    status: 'GENERATED',
    org_data: {
      departments: [
        {
          code: 'CORE_ENG',
          name: 'Core Engineering',
          purpose: 'Platform build',
          budget_percentage: 60,
          head_role_id: 'CTO',
        },
      ],
      roles: [
        {
          role_id: 'CEO',
          title: 'Chief Executive Officer',
          department_code: 'EXECUTIVE',
          level: 'EXECUTIVE',
          reports_to: null,
          responsibilities: ['Vision'],
          deliverables: ['Roadmap'],
          skills: ['Strategy'],
          tools: ['VEOS'],
          kpis: ['ARR'],
          is_consolidated: false,
          explanation: 'Root position',
        },
        {
          role_id: 'CTO',
          title: 'Chief Technology Officer',
          department_code: 'CORE_ENG',
          level: 'EXECUTIVE',
          reports_to: 'CEO',
          responsibilities: ['Tech architecture'],
          deliverables: ['Specs'],
          skills: ['Distributed systems'],
          tools: ['Python', 'FastAPI'],
          kpis: ['Latency'],
          is_consolidated: true,
          explanation: 'Technical leader',
        },
      ],
      consolidation_summary: 'Consolidated CTO',
      consolidation_recommendations: [],
      stage_adaptations: 'Split at Series A',
    },
    founder_modifications: {},
    llm_provider: 'ollama',
    model_name: 'llama3.1:latest',
    created_at: '2026-11-15T00:00:00Z',
    updated_at: '2026-11-15T00:00:00Z',
  };

  it('generates an organizational hierarchy successfully', async () => {
    (apiClient.post as any).mockResolvedValue({ data: mockOrgResponse });

    const result = await organizationApi.generateOrganization('ent-456', {
      target_stage: 'MVP',
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-456/organizations/generate',
      { target_stage: 'MVP' }
    );
    expect(result.id).toBe('org-123');
    expect(result.org_data.roles.length).toBe(2);
  });

  it('lists organization hierarchy versions', async () => {
    (apiClient.get as any).mockResolvedValue({ data: [mockOrgResponse] });

    const list = await organizationApi.listOrganizations('ent-456');

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/enterprises/ent-456/organizations');
    expect(list.length).toBe(1);
    expect(list[0].version).toBe(1);
  });

  it('updates an organization hierarchy with founder modifications', async () => {
    const modified = { ...mockOrgResponse, status: 'MODIFIED' as const };
    (apiClient.patch as any).mockResolvedValue({ data: modified });

    const result = await organizationApi.updateOrganization('ent-456', 'org-123', mockOrgResponse.org_data);

    expect(apiClient.patch).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-456/organizations/org-123',
      { org_data: mockOrgResponse.org_data }
    );
    expect(result.status).toBe('MODIFIED');
  });

  it('approves an organization hierarchy and syncs to database', async () => {
    const approved = { ...mockOrgResponse, status: 'APPROVED' as const };
    (apiClient.post as any).mockResolvedValue({ data: approved });

    const result = await organizationApi.approveOrganization('ent-456', 'org-123', true);

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/enterprises/ent-456/organizations/org-123/approve',
      { sync_to_departments: true }
    );
    expect(result.status).toBe('APPROVED');
  });
});
