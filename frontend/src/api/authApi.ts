import { apiClient } from './client';
import { AuthResponse, User } from '../types/auth';

export const authApi = {
  async register(data: { email: string; password: string; full_name: string }): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/api/v1/auth/register', data);
    return response.data;
  },

  async login(data: { email: string; password: string }): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/api/v1/auth/login', data);
    return response.data;
  },

  async getMe(): Promise<User> {
    const response = await apiClient.get<User>('/api/v1/auth/me');
    return response.data;
  },

  async updateProfile(data: { full_name?: string; avatar_url?: string }): Promise<User> {
    const response = await apiClient.patch<User>('/api/v1/auth/me', data);
    return response.data;
  },

  async changePassword(data: { current_password: string; new_password: string }): Promise<{ success: boolean; message: string }> {
    const response = await apiClient.post<{ success: boolean; message: string }>('/api/v1/auth/change-password', data);
    return response.data;
  },
};
