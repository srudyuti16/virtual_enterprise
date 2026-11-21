import { apiClient } from './client';
import { BusinessAnalysis, StructuredBusinessBlueprint } from '../types/intelligence';

export const intelligenceApi = {
  async generateBlueprint(
    enterpriseId: string,
    data?: { business_description?: string; model?: string; temperature?: number }
  ): Promise<BusinessAnalysis> {
    const response = await apiClient.post<BusinessAnalysis>(
      `/api/v1/enterprises/${enterpriseId}/analyses/generate`,
      data || {}
    );
    return response.data;
  },

  async listAnalyses(enterpriseId: string): Promise<BusinessAnalysis[]> {
    const response = await apiClient.get<BusinessAnalysis[]>(
      `/api/v1/enterprises/${enterpriseId}/analyses`
    );
    return response.data;
  },

  async getAnalysis(enterpriseId: string, analysisId: string): Promise<BusinessAnalysis> {
    const response = await apiClient.get<BusinessAnalysis>(
      `/api/v1/enterprises/${enterpriseId}/analyses/${analysisId}`
    );
    return response.data;
  },

  async updateBlueprint(
    enterpriseId: string,
    analysisId: string,
    blueprint: StructuredBusinessBlueprint
  ): Promise<BusinessAnalysis> {
    const response = await apiClient.patch<BusinessAnalysis>(
      `/api/v1/enterprises/${enterpriseId}/analyses/${analysisId}`,
      { blueprint }
    );
    return response.data;
  },

  async approveBlueprint(
    enterpriseId: string,
    analysisId: string,
    applyToEnterprise = true
  ): Promise<BusinessAnalysis> {
    const response = await apiClient.post<BusinessAnalysis>(
      `/api/v1/enterprises/${enterpriseId}/analyses/${analysisId}/approve`,
      { apply_to_enterprise: applyToEnterprise }
    );
    return response.data;
  },
};
