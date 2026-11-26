import React, { useState, useEffect } from 'react';
import {
  KanbanBoard as KanbanBoardType,
  Project,
  TaskStatus,
  TaskSummary,
} from '../../types/task';
import { AgentSummary } from '../../types/agent';
import { taskApi } from '../../api/taskApi';
import { agentApi } from '../../api/agentApi';
import { TaskDetailModal } from './TaskDetailModal';
import { CreateTaskModal } from './CreateTaskModal';
import { ProjectModal } from './ProjectModal';
import {
  FolderKanban,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  Folder,
  LayoutGrid,
  List,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardSkeleton,
  EmptyState,
  KpiSkeleton,
  ProgressBar,
} from '../ui';
import { getPriorityClasses, getTaskStatusMeta } from '../../utils/status';

interface KanbanBoardProps {
  enterpriseId: string;
  initialSelectedTaskId?: string | null;
  onTasksUpdated?: () => void;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  enterpriseId,
  initialSelectedTaskId = null,
  onTasksUpdated,
}) => {
  const [board, setBoard] = useState<KanbanBoardType | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [allTasks, setAllTasks] = useState<TaskSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'BOARD' | 'LIST'>('BOARD');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(initialSelectedTaskId);
  const [isDetailOpen, setIsDetailOpen] = useState(Boolean(initialSelectedTaskId));
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);

  useEffect(() => {
    if (initialSelectedTaskId) {
      setSelectedTaskId(initialSelectedTaskId);
      setIsDetailOpen(true);
    }
  }, [initialSelectedTaskId]);

  useEffect(() => {
    loadData();
  }, [enterpriseId, selectedProjectId]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [boardData, projectsData, agentsData, tasksData] = await Promise.all([
        taskApi.getKanbanBoard(enterpriseId, selectedProjectId || undefined),
        taskApi.listProjects(enterpriseId),
        agentApi.listAgents(enterpriseId),
        taskApi.listTasks(enterpriseId),
      ]);
      setBoard(boardData);
      setProjects(projectsData);
      setAgents(agentsData);
      setAllTasks(tasksData);
      onTasksUpdated?.();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load task board data.');
    } finally {
      setLoading(false);
    }
  };

  const handleCardClick = (taskId: string) => {
    setSelectedTaskId(taskId);
    setIsDetailOpen(true);
  };

  const getLaneDot = (status: TaskStatus) => {
    switch (status) {
      case 'BACKLOG':
        return 'bg-slate-400';
      case 'PENDING_DEPENDENCIES':
        return 'bg-amber-500';
      case 'READY':
        return 'bg-emerald-500';
      case 'IN_PROGRESS':
        return 'bg-indigo-600';
      case 'UNDER_REVIEW':
        return 'bg-violet-600';
      case 'COMPLETED':
        return 'bg-emerald-600';
      default:
        return 'bg-slate-400';
    }
  };

  const filteredColumns = board?.columns.map((col) => {
    if (!searchQuery.trim()) return col;
    const q = searchQuery.toLowerCase();
    const filteredTasks = col.tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.assigned_agent_name && t.assigned_agent_name.toLowerCase().includes(q)) ||
        (t.assigned_agent_callsign && t.assigned_agent_callsign.toLowerCase().includes(q))
    );
    return { ...col, tasks: filteredTasks, count: filteredTasks.length };
  });

  const filteredTasksList = allTasks.filter((t) => {
    if (selectedProjectId && t.project_id !== selectedProjectId) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      (t.assigned_agent_name && t.assigned_agent_name.toLowerCase().includes(q)) ||
      (t.assigned_agent_callsign && t.assigned_agent_callsign.toLowerCase().includes(q))
    );
  });

  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.status === 'COMPLETED').length;
  const inProgressTasks = allTasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const underReviewTasks = allTasks.filter((t) => t.status === 'UNDER_REVIEW').length;
  const readyTasks = allTasks.filter((t) => t.status === 'READY').length;
  const pendingDepTasks = allTasks.filter((t) => t.status === 'PENDING_DEPENDENCIES').length;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Projects & Task Execution
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track multi-agent initiatives, dependency progression, deliverables, and founder sign-offs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setViewMode('BOARD')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'BOARD'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Kanban Board"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'LIST'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Table List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            leftIcon={<FolderKanban className="w-3.5 h-3.5 text-indigo-600" />}
            onClick={() => setIsProjectModalOpen(true)}
          >
            Projects ({projects.length})
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setIsCreateOpen(true)}
          >
            Create Task
          </Button>
        </div>
      </div>

      {/* Metrics Bar */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Card padding="sm">
            <span className="text-[11px] font-medium text-slate-500 block">Total Tasks</span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{totalTasks}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-amber-700 block">Waiting Deps</span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{pendingDepTasks}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-emerald-700 block">Ready to Run</span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{readyTasks}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-indigo-700 block">In Progress</span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{inProgressTasks}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-violet-700 block">Under Review</span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{underReviewTasks}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-emerald-700 block">Completed</span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
              {completedTasks}{' '}
              <span className="text-xs text-slate-400 font-medium">
                ({totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0}%)
              </span>
            </div>
          </Card>
        </div>
      )}

      {/* Active Projects Strip */}
      {projects.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.slice(0, 3).map((p) => {
            const isSelected = selectedProjectId === p.id;
            return (
              <Card
                key={p.id}
                hoverable
                padding="sm"
                onClick={() => setSelectedProjectId(isSelected ? null : p.id)}
                className={isSelected ? 'ring-2 ring-indigo-500/25 border-indigo-500' : ''}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-slate-900 truncate">{p.name}</span>
                  <Badge tone={isSelected ? 'indigo' : 'neutral'}>{p.status}</Badge>
                </div>
                <ProgressBar
                  value={p.progress_percentage}
                  size="xs"
                  showLabel
                  label={`${p.completed_tasks}/${p.total_tasks} tasks`}
                />
              </Card>
            );
          })}
        </div>
      )}

      {/* Search & Project Filter Bar */}
      <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap flex-1">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-700">
            <Folder className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <select
              value={selectedProjectId || ''}
              onChange={(e) => setSelectedProjectId(e.target.value || null)}
              className="bg-transparent text-slate-900 focus:outline-none cursor-pointer font-medium"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.progress_percentage}%)
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks by title or agent..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        <Button
          variant="outline"
          size="xs"
          onClick={loadData}
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Sync Board
        </Button>
      </Card>

      {error && (
        <div className="p-4 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl font-medium">
          {error}
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : allTasks.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-6 h-6" />}
          title="No projects or tasks initialized yet"
          description="Create your first project or dispatch a task directly to an AI employee to orchestrate deliverables."
          secondaryAction={{
            label: 'Manage Projects',
            onClick: () => setIsProjectModalOpen(true),
          }}
          primaryAction={{
            label: 'Create First Task',
            icon: <Plus className="w-4 h-4" />,
            onClick: () => setIsCreateOpen(true),
          }}
        />
      ) : viewMode === 'BOARD' && board && filteredColumns ? (
        /* KANBAN BOARD VIEW */
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3.5 items-start">
          {filteredColumns.map((col) => (
            <div
              key={col.status}
              className="bg-slate-100/75 border border-slate-200/80 rounded-2xl p-3 space-y-3 flex flex-col min-h-[480px]"
            >
              <div className="flex items-center justify-between px-1 pb-1.5 border-b border-slate-200/80">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${getLaneDot(col.status)}`} />
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {col.label}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-slate-600 border border-slate-200 tabular-nums shadow-xs">
                  {col.count}
                </span>
              </div>

              <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[680px]">
                {col.tasks.length === 0 ? (
                  <div className="p-6 text-center text-[11px] text-slate-400">
                    Empty lane
                  </div>
                ) : (
                  col.tasks.map((task) => (
                    <div
                      key={task.id}
                      onClick={() => handleCardClick(task.id)}
                      className="p-3.5 bg-white hover:border-indigo-300 border border-slate-200/90 rounded-xl cursor-pointer transition-all shadow-card hover:shadow-card-hover hover:-translate-y-0.5 space-y-2.5 group"
                    >
                      <div className="flex items-center justify-between gap-1 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${getPriorityClasses(
                            task.priority
                          )}`}
                        >
                          {task.priority}
                        </span>
                        {task.project_name && (
                          <span className="text-[10px] text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded-md border border-indigo-200/70 truncate max-w-[110px] font-medium">
                            {task.project_name}
                          </span>
                        )}
                      </div>

                      <h4 className="text-xs font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors leading-snug line-clamp-2">
                        {task.title}
                      </h4>

                      {task.unsatisfied_dependencies_count > 0 && (
                        <div className="flex items-center gap-1.5 text-[10px] text-amber-800 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200/80 font-medium">
                          <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                          <span>{task.unsatisfied_dependencies_count} unmet dep(s)</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                        {task.assigned_agent_callsign ? (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Avatar
                              name={task.assigned_agent_name || task.assigned_agent_callsign}
                              size="xs"
                            />
                            <span className="text-slate-700 font-mono text-[10px] font-semibold truncate max-w-[90px]">
                              {task.assigned_agent_callsign}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[10px]">Unassigned</span>
                        )}

                        <div className="flex items-center gap-1.5 shrink-0">
                          {task.requires_approval && (
                            <span title="Requires Founder Approval">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            </span>
                          )}
                          {task.has_output_artifacts && (
                            <span title="Deliverables Attached">
                              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* LIST VIEW */
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Assignee</th>
                  <th className="py-3 px-4">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTasksList.map((task) => {
                  const sMeta = getTaskStatusMeta(task.status);
                  return (
                    <tr
                      key={task.id}
                      onClick={() => handleCardClick(task.id)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900">{task.title}</td>
                      <td className="py-3 px-4">
                        <Badge tone={sMeta.tone} dot>
                          {sMeta.label}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${getPriorityClasses(
                            task.priority
                          )}`}
                        >
                          {task.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {task.project_name || '—'}
                      </td>
                      <td className="py-3 px-4">
                        {task.assigned_agent_name ? (
                          <div className="flex items-center gap-2">
                            <Avatar name={task.assigned_agent_name} size="xs" />
                            <span className="text-slate-700 font-medium">
                              {task.assigned_agent_name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 tabular-nums">
                        {task.deadline ? new Date(task.deadline).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modals */}
      <TaskDetailModal
        enterpriseId={enterpriseId}
        taskId={selectedTaskId}
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedTaskId(null);
        }}
        onTaskUpdated={loadData}
        availableTasks={allTasks}
        agents={agents}
      />

      <CreateTaskModal
        enterpriseId={enterpriseId}
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        projects={projects}
        agents={agents}
        existingTasks={allTasks}
        onTaskCreated={loadData}
        defaultProjectId={selectedProjectId}
      />

      <ProjectModal
        enterpriseId={enterpriseId}
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        projects={projects}
        onProjectCreated={() => loadData()}
        onSelectProject={(pId) => setSelectedProjectId(pId)}
        selectedProjectId={selectedProjectId}
      />
    </div>
  );
};
