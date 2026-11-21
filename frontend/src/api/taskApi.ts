import { apiClient } from './client';
import {
  KanbanBoard,
  Project,
  ProjectCreateInput,
  ProjectUpdateInput,
  TaskDetail,
  TaskCreateInput,
  TaskReviewInput,
  TaskStatusTransitionInput,
  TaskSummary,
  TaskUpdateInput,
} from '../types/task';

export const taskApi = {
  // ===========================================================================
  // PROJECTS
  // ===========================================================================

  async listProjects(enterpriseId: string): Promise<Project[]> {
    const response = await apiClient.get<Project[]>(
      `/api/v1/enterprises/${enterpriseId}/projects`
    );
    return response.data;
  },

  async getProject(enterpriseId: string, projectId: string): Promise<Project> {
    const response = await apiClient.get<Project>(
      `/api/v1/enterprises/${enterpriseId}/projects/${projectId}`
    );
    return response.data;
  },

  async createProject(
    enterpriseId: string,
    data: ProjectCreateInput
  ): Promise<Project> {
    const response = await apiClient.post<Project>(
      `/api/v1/enterprises/${enterpriseId}/projects`,
      data
    );
    return response.data;
  },

  async updateProject(
    enterpriseId: string,
    projectId: string,
    data: ProjectUpdateInput
  ): Promise<Project> {
    const response = await apiClient.put<Project>(
      `/api/v1/enterprises/${enterpriseId}/projects/${projectId}`,
      data
    );
    return response.data;
  },

  // ===========================================================================
  // TASKS
  // ===========================================================================

  async listTasks(
    enterpriseId: string,
    params?: {
      project_id?: string;
      department_id?: string;
      assigned_agent_id?: string;
      status?: string;
      priority?: string;
      search?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<TaskSummary[]> {
    const response = await apiClient.get<TaskSummary[]>(
      `/api/v1/enterprises/${enterpriseId}/tasks`,
      { params }
    );
    return response.data;
  },

  async getKanbanBoard(
    enterpriseId: string,
    projectId?: string
  ): Promise<KanbanBoard> {
    const response = await apiClient.get<KanbanBoard>(
      `/api/v1/enterprises/${enterpriseId}/tasks/kanban`,
      { params: projectId ? { project_id: projectId } : undefined }
    );
    return response.data;
  },

  async getTask(enterpriseId: string, taskId: string): Promise<TaskDetail> {
    const response = await apiClient.get<TaskDetail>(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}`
    );
    return response.data;
  },

  async createTask(
    enterpriseId: string,
    data: TaskCreateInput
  ): Promise<TaskDetail> {
    const response = await apiClient.post<TaskDetail>(
      `/api/v1/enterprises/${enterpriseId}/tasks`,
      data
    );
    return response.data;
  },

  async updateTask(
    enterpriseId: string,
    taskId: string,
    data: TaskUpdateInput
  ): Promise<TaskDetail> {
    const response = await apiClient.put<TaskDetail>(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}`,
      data
    );
    return response.data;
  },

  async transitionTaskStatus(
    enterpriseId: string,
    taskId: string,
    data: TaskStatusTransitionInput
  ): Promise<TaskDetail> {
    const response = await apiClient.post<TaskDetail>(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}/status`,
      data
    );
    return response.data;
  },

  async reviewTask(
    enterpriseId: string,
    taskId: string,
    data: TaskReviewInput
  ): Promise<TaskDetail> {
    const response = await apiClient.post<TaskDetail>(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}/review`,
      data
    );
    return response.data;
  },

  async addDependency(
    enterpriseId: string,
    taskId: string,
    dependsOnTaskId: string,
    dependencyType: string = 'BLOCKING'
  ): Promise<TaskDetail> {
    const response = await apiClient.post<TaskDetail>(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}/dependencies`,
      {
        depends_on_task_id: dependsOnTaskId,
        dependency_type: dependencyType,
      }
    );
    return response.data;
  },

  async removeDependency(
    enterpriseId: string,
    taskId: string,
    dependsOnTaskId: string
  ): Promise<TaskDetail> {
    const response = await apiClient.delete<TaskDetail>(
      `/api/v1/enterprises/${enterpriseId}/tasks/${taskId}/dependencies/${dependsOnTaskId}`
    );
    return response.data;
  },
};
