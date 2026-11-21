import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuthStore } from './useAuthStore';
import { authApi } from '../api/authApi';
import { enterpriseApi } from '../api/enterpriseApi';

vi.mock('../api/authApi');
vi.mock('../api/enterpriseApi');

describe('useAuthStore', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    useAuthStore.setState({
      user: null,
      token: null,
      businesses: [],
      activeBusiness: null,
      isLoading: false,
      error: null,
    });
  });

  it('successfully logs in, saves token, and loads businesses', async () => {
    const mockUser = {
      id: 'user-1',
      email: 'founder@veos.dev',
      full_name: 'Jane Founder',
      is_active: true,
      created_at: '2026-11-15T00:00:00Z',
      updated_at: '2026-11-15T00:00:00Z',
    };

    const mockEnterprise = {
      id: 'biz-1',
      owner_id: 'user-1',
      name: 'Cybernetic Corp',
      slug: 'cybernetic-corp',
      stage: 'MVP' as const,
      industry: 'AI',
      goals: ['Ship MVP'],
      primary_currency: 'USD',
      global_budget_cap: 10000,
      current_burn: 0,
      is_active: true,
      created_at: '2026-11-15T00:00:00Z',
      updated_at: '2026-11-15T00:00:00Z',
    };

    vi.spyOn(authApi, 'login').mockResolvedValue({
      access_token: 'fake-jwt-token-123',
      token_type: 'bearer',
      user: mockUser,
    });

    vi.spyOn(enterpriseApi, 'listEnterprises').mockResolvedValue([mockEnterprise]);

    await useAuthStore.getState().login('founder@veos.dev', 'SecretPassword123!');

    expect(localStorage.getItem('veos_token')).toBe('fake-jwt-token-123');
    expect(useAuthStore.getState().user?.email).toBe('founder@veos.dev');
    expect(useAuthStore.getState().activeBusiness?.name).toBe('Cybernetic Corp');
  });

  it('supports creating a new business and setting it as active', async () => {
    const newBiz = {
      id: 'biz-2',
      owner_id: 'user-1',
      name: 'Quantum SaaS',
      slug: 'quantum-saas',
      stage: 'IDEATION' as const,
      industry: 'DeepTech',
      goals: ['Draft patent'],
      primary_currency: 'USD',
      global_budget_cap: 5000,
      current_burn: 0,
      is_active: true,
      created_at: '2026-11-15T00:00:00Z',
      updated_at: '2026-11-15T00:00:00Z',
    };

    vi.spyOn(enterpriseApi, 'createEnterprise').mockResolvedValue(newBiz);

    const created = await useAuthStore.getState().createBusiness({
      name: 'Quantum SaaS',
      industry: 'DeepTech',
      stage: 'IDEATION',
      goals: ['Draft patent'],
    });

    expect(created.name).toBe('Quantum SaaS');
    expect(useAuthStore.getState().activeBusiness?.id).toBe('biz-2');
    expect(localStorage.getItem('veos_active_biz')).toBe('biz-2');
  });

  it('clears state and storage on logout', () => {
    localStorage.setItem('veos_token', 'test-token');
    localStorage.setItem('veos_active_biz', 'biz-1');

    useAuthStore.getState().logout();

    expect(localStorage.getItem('veos_token')).toBeNull();
    expect(localStorage.getItem('veos_active_biz')).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().activeBusiness).toBeNull();
  });
});
