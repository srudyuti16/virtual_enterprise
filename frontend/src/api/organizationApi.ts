import { apiClient } from './client';
import {
  OrganizationHierarchyResponse,
  OrgGenerateRequest,
  ReactFlowGraphResponse,
  StructuredOrgHierarchy,
} from '../types/organization';

export const organizationApi = {
  async generateOrganization(
    enterpriseId: string,
    data?: OrgGenerateRequest
  ): Promise<OrganizationHierarchyResponse> {
    const response = await apiClient.post<OrganizationHierarchyResponse>(
      `/api/v1/enterprises/${enterpriseId}/organizations/generate`,
      data || {}
    );
    return response.data;
  },

  async listOrganizations(enterpriseId: string): Promise<OrganizationHierarchyResponse[]> {
    const response = await apiClient.get<OrganizationHierarchyResponse[]>(
      `/api/v1/enterprises/${enterpriseId}/organizations`
    );
    return response.data;
  },

  async getOrganization(
    enterpriseId: string,
    orgId: string
  ): Promise<OrganizationHierarchyResponse> {
    const response = await apiClient.get<OrganizationHierarchyResponse>(
      `/api/v1/enterprises/${enterpriseId}/organizations/${orgId}`
    );
    return response.data;
  },

  async updateOrganization(
    enterpriseId: string,
    orgId: string,
    orgData: StructuredOrgHierarchy
  ): Promise<OrganizationHierarchyResponse> {
    const response = await apiClient.patch<OrganizationHierarchyResponse>(
      `/api/v1/enterprises/${enterpriseId}/organizations/${orgId}`,
      { org_data: orgData }
    );
    return response.data;
  },

  async approveOrganization(
    enterpriseId: string,
    orgId: string,
    syncToDepartments = true
  ): Promise<OrganizationHierarchyResponse> {
    const response = await apiClient.post<OrganizationHierarchyResponse>(
      `/api/v1/enterprises/${enterpriseId}/organizations/${orgId}/approve`,
      { sync_to_departments: syncToDepartments }
    );
    return response.data;
  },

  async getGraph(
    enterpriseId: string,
    orgId: string
  ): Promise<ReactFlowGraphResponse> {
    const response = await apiClient.get<ReactFlowGraphResponse>(
      `/api/v1/enterprises/${enterpriseId}/organizations/${orgId}/graph`
    );
    return response.data;
  },
};
