import { describe, it, expect, vi, beforeEach } from 'vitest';
import { taskApi } from './taskApi';
import { apiClient } from './client';
import { KanbanBoard, Project, TaskDetail, TaskSummary } from '../types/task';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('taskApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockProject: Project = {
    id: 'proj-1',
    enterprise_id: 'ent-1',
    name: 'Orbital Guidance System',
    description: 'Autonomous propulsion and attitude control software.',
    status: 'ACTIVE',
    target_deadline: '2026-12-31T00:00:00Z',
    budget_allocated: 50000,
    budget_spent: 0,
    total_tasks: 4,
    completed_tasks: 2,
    progress_percentage: 50.0,
    created_at: '2026-11-15T00:00:00Z',
    updated_at: '2026-11-15T00:00:00Z',
  };

  const mockTaskSummary: TaskSummary = {
    id: 'task-1',
    enterprise_id: 'ent-1',
    project_id: 'proj-1',
    project_name: 'Orbital Guidance System',
    department_id: 'dept-1',
    department_code: 'ENG',
    assigned_agent_id: 'agent-1',
    assigned_agent_name: 'Julian Vance',
    assigned_agent_callsign: 'CTO',
    title: 'Implement Kalman Filter Algorithm',
    status: 'READY',
    priority: 'HIGH',
    requires_approval: true,
    deadline: '2026-12-01T00:00:00Z',
    blocking_dependencies_count: 0,
    unsatisfied_dependencies_count: 0,
    has_output_artifacts: false,
    created_at: '2026-11-15T00:00:00Z',
    updated_at: '2026-11-15T00:00:00Z',
  };

  const mockTaskDetail: TaskDetail = {
    ...mockTaskSummary,
    department_name: 'Core Engineering',
    assigned_agent_avatar: null,
    created_by_actor_type: 'CEO',
    created_by_actor_id: 'user-1',
    description: 'Implement discrete-time Kalman filter for noisy telemetry feeds.',
    depth: 0,
    approved_by: null,
    approved_at: null,
    review_notes: null,
    input_artifacts: {},
    output_artifacts: {},
    deliverables: {},
    error_details: null,
    started_at: null,
    completed_at: null,
    dependencies: [],
    dependents: [],
    history: [
      {
        timestamp: '2026-11-15T00:00:00Z',
        from_status: null,
        to_status: 'BACKLOG',
        action: 'CREATED',
        note: 'Task created.',
        actor: 'CEO',
      },
    ],
  };

  describe('Project Management', () => {
    it('listProjects calls GET /api/v1/enterprises/:id/projects', async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [mockProject] });
      const result = await taskApi.listProjects('ent-1');
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/enterprises/ent-1/projects');
      expect(result).toEqual([mockProject]);
    });

    it('createProject calls POST /api/v1/enterprises/:id/projects with payload', async () => {
      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockProject });
      const result = await taskApi.createProject('ent-1', {
        name: 'Orbital Guidance System',
        budget_allocated: 50000,
      });
      expect(apiClient.post).toHaveBeenCalledWith('/api/v1/enterprises/ent-1/projects', {
        name: 'Orbital Guidance System',
        budget_allocated: 50000,
      });
      expect(result).toEqual(mockProject);
    });

    it('updateProject calls PUT /api/v1/enterprises/:id/projects/:id with updates', async () => {
      vi.mocked(apiClient.put).mockResolvedValueOnce({ data: { ...mockProject, status: 'COMPLETED' } });
      const result = await taskApi.updateProject('ent-1', 'proj-1', { status: 'COMPLETED' });
      expect(apiClient.put).toHaveBeenCalledWith('/api/v1/enterprises/ent-1/projects/proj-1', {
        status: 'COMPLETED',
      });
      expect(result.status).toBe('COMPLETED');
    });
  });

  describe('Task Operations', () => {
    it('listTasks calls GET /api/v1/enterprises/:id/tasks with query parameters', async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [mockTaskSummary] });
      const result = await taskApi.listTasks('ent-1', { status: 'READY', priority: 'HIGH' });
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/enterprises/ent-1/tasks', {
        params: { status: 'READY', priority: 'HIGH' },
      });
      expect(result).toEqual([mockTaskSummary]);
    });

    it('getKanbanBoard calls GET /api/v1/enterprises/:id/tasks/kanban', async () => {
      const mockKanban: KanbanBoard = {
        enterprise_id: 'ent-1',
        project_id: null,
        total_tasks: 1,
        columns: [
          { status: 'READY', label: 'Ready', count: 1, tasks: [mockTaskSummary] },
        ],
      };
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockKanban });
      const result = await taskApi.getKanbanBoard('ent-1');
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/enterprises/ent-1/tasks/kanban', {
        params: undefined,
      });
      expect(result).toEqual(mockKanban);
    });

    it('createTask calls POST /api/v1/enterprises/:id/tasks', async () => {
      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockTaskDetail });
      const result = await taskApi.createTask('ent-1', {
        title: 'Implement Kalman Filter Algorithm',
        priority: 'HIGH',
      });
      expect(apiClient.post).toHaveBeenCalledWith('/api/v1/enterprises/ent-1/tasks', {
        title: 'Implement Kalman Filter Algorithm',
        priority: 'HIGH',
      });
      expect(result).toEqual(mockTaskDetail);
    });

    it('transitionTaskStatus calls POST /api/v1/enterprises/:id/tasks/:id/status', async () => {
      const updated = { ...mockTaskDetail, status: 'IN_PROGRESS' as const };
      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: updated });
      const result = await taskApi.transitionTaskStatus('ent-1', 'task-1', {
        target_status: 'IN_PROGRESS',
        note: 'Starting execution.',
      });
      expect(apiClient.post).toHaveBeenCalledWith(
        '/api/v1/enterprises/ent-1/tasks/task-1/status',
        { target_status: 'IN_PROGRESS', note: 'Starting execution.' }
      );
      expect(result.status).toBe('IN_PROGRESS');
    });

    it('reviewTask handles deliverable submission and founder approval', async () => {
      const approved = { ...mockTaskDetail, status: 'COMPLETED' as const, approved_by: 'CEO' };
      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: approved });
      const result = await taskApi.reviewTask('ent-1', 'task-1', {
        action: 'approve',
        review_notes: 'Approved.',
      });
      expect(apiClient.post).toHaveBeenCalledWith(
        '/api/v1/enterprises/ent-1/tasks/task-1/review',
        { action: 'approve', review_notes: 'Approved.' }
      );
      expect(result.status).toBe('COMPLETED');
      expect(result.approved_by).toBe('CEO');
    });

    it('addDependency and removeDependency manage prerequisite graph edges', async () => {
      vi.mocked(apiClient.post).mockResolvedValueOnce({ data: mockTaskDetail });
      await taskApi.addDependency('ent-1', 'task-1', 'task-2', 'BLOCKING');
      expect(apiClient.post).toHaveBeenCalledWith(
        '/api/v1/enterprises/ent-1/tasks/task-1/dependencies',
        { depends_on_task_id: 'task-2', dependency_type: 'BLOCKING' }
      );

      vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: mockTaskDetail });
      await taskApi.removeDependency('ent-1', 'task-1', 'task-2');
      expect(apiClient.delete).toHaveBeenCalledWith(
        '/api/v1/enterprises/ent-1/tasks/task-1/dependencies/task-2'
      );
    });
  });
});
