import { apiClient } from './client';
import { Enterprise, EnterpriseCreateInput, EnterpriseUpdateInput } from '../types/auth';

export const enterpriseApi = {
  async listEnterprises(): Promise<Enterprise[]> {
    const response = await apiClient.get<Enterprise[]>('/api/v1/enterprises');
    return response.data;
  },

  async createEnterprise(data: EnterpriseCreateInput): Promise<Enterprise> {
    const response = await apiClient.post<Enterprise>('/api/v1/enterprises', data);
    return response.data;
  },

  async getEnterprise(id: string): Promise<Enterprise> {
    const response = await apiClient.get<Enterprise>(`/api/v1/enterprises/${id}`);
    return response.data;
  },

  async updateEnterprise(id: string, data: EnterpriseUpdateInput): Promise<Enterprise> {
    const response = await apiClient.patch<Enterprise>(`/api/v1/enterprises/${id}`, data);
    return response.data;
  },

  async deleteEnterprise(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/enterprises/${id}`);
  },
};
