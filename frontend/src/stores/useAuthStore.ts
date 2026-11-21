import { create } from 'zustand';
import { User, Enterprise, EnterpriseCreateInput, EnterpriseUpdateInput } from '../types/auth';
import { authApi } from '../api/authApi';
import { enterpriseApi } from '../api/enterpriseApi';

interface AuthState {
  user: User | null;
  token: string | null;
  businesses: Enterprise[];
  activeBusiness: Enterprise | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  logout: () => void;
  updateProfile: (fullName?: string, avatarUrl?: string) => Promise<void>;
  loadBusinesses: () => Promise<void>;
  setActiveBusiness: (business: Enterprise) => void;
  createBusiness: (data: EnterpriseCreateInput) => Promise<Enterprise>;
  updateBusiness: (id: string, data: EnterpriseUpdateInput) => Promise<void>;
  deleteBusiness: (id: string) => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem('veos_token'),
  businesses: [],
  activeBusiness: null,
  isLoading: true,
  error: null,

  clearError: () => set({ error: null }),

  initialize: async () => {
    const token = localStorage.getItem('veos_token');
    if (!token) {
      set({ isLoading: false, user: null, token: null });
      return;
    }

    try {
      set({ isLoading: true, error: null });
      const user = await authApi.getMe();
      const businesses = await enterpriseApi.listEnterprises();

      const savedBizId = localStorage.getItem('veos_active_biz');
      const activeBiz = businesses.find((b) => b.id === savedBizId) || businesses[0] || null;

      if (activeBiz) {
        localStorage.setItem('veos_active_biz', activeBiz.id);
      }

      set({ user, token, businesses, activeBusiness: activeBiz, isLoading: false });
    } catch {
      localStorage.removeItem('veos_token');
      localStorage.removeItem('veos_active_biz');
      set({ user: null, token: null, businesses: [], activeBusiness: null, isLoading: false });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const response = await authApi.login({ email, password });
      localStorage.setItem('veos_token', response.access_token);
      set({ user: response.user, token: response.access_token });

      // Fetch owned businesses
      const businesses = await enterpriseApi.listEnterprises();
      const activeBiz = businesses[0] || null;
      if (activeBiz) {
        localStorage.setItem('veos_active_biz', activeBiz.id);
      }

      set({ businesses, activeBusiness: activeBiz, isLoading: false });
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Login failed';
      set({ error: msg, isLoading: false });
      throw new Error(msg);
    }
  },

  register: async (email, password, fullName) => {
    set({ isLoading: true, error: null });
    try {
      const response = await authApi.register({ email, password, full_name: fullName });
      localStorage.setItem('veos_token', response.access_token);
      set({ user: response.user, token: response.access_token, businesses: [], activeBusiness: null, isLoading: false });
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Registration failed';
      set({ error: msg, isLoading: false });
      throw new Error(msg);
    }
  },

  logout: () => {
    localStorage.removeItem('veos_token');
    localStorage.removeItem('veos_active_biz');
    set({ user: null, token: null, businesses: [], activeBusiness: null, error: null });
  },

  updateProfile: async (fullName, avatarUrl) => {
    try {
      const updated = await authApi.updateProfile({ full_name: fullName, avatar_url: avatarUrl });
      set({ user: updated });
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'Failed to update profile';
      throw new Error(msg);
    }
  },

  loadBusinesses: async () => {
    try {
      const businesses = await enterpriseApi.listEnterprises();
      const currentActive = get().activeBusiness;
      const matched = businesses.find((b) => b.id === currentActive?.id) || businesses[0] || null;
      set({ businesses, activeBusiness: matched });
      if (matched) {
        localStorage.setItem('veos_active_biz', matched.id);
      }
    } catch (err: any) {
      console.error('Failed to load businesses:', err);
    }
  },

  setActiveBusiness: (business: Enterprise) => {
    localStorage.setItem('veos_active_biz', business.id);
    set({ activeBusiness: business });
  },

  createBusiness: async (data: EnterpriseCreateInput) => {
    set({ isLoading: true, error: null });
    try {
      const created = await enterpriseApi.createEnterprise(data);
      const updatedList = [created, ...get().businesses];
      localStorage.setItem('veos_active_biz', created.id);
      set({ businesses: updatedList, activeBusiness: created, isLoading: false });
      return created;
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'Failed to create business';
      set({ error: msg, isLoading: false });
      throw new Error(msg);
    }
  },

  updateBusiness: async (id: string, data: EnterpriseUpdateInput) => {
    try {
      const updated = await enterpriseApi.updateEnterprise(id, data);
      const updatedList = get().businesses.map((b) => (b.id === id ? updated : b));
      set({
        businesses: updatedList,
        activeBusiness: get().activeBusiness?.id === id ? updated : get().activeBusiness,
      });
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'Failed to update business';
      throw new Error(msg);
    }
  },

  deleteBusiness: async (id: string) => {
    try {
      await enterpriseApi.deleteEnterprise(id);
      const remaining = get().businesses.filter((b) => b.id !== id);
      const newActive = remaining[0] || null;
      if (newActive) {
        localStorage.setItem('veos_active_biz', newActive.id);
      } else {
        localStorage.removeItem('veos_active_biz');
      }
      set({ businesses: remaining, activeBusiness: newActive });
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'Failed to delete business';
      throw new Error(msg);
    }
  },
}));
