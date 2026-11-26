import React, { useState, useEffect } from 'react';
import { KanbanBoard as KanbanBoardType, Project, TaskStatus, TaskSummary } from '../../types/task';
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
} from 'lucide-react';

interface KanbanBoardProps {
  enterpriseId: string;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ enterpriseId }) => {
  const [board, setBoard] = useState<KanbanBoardType | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [allTasks, setAllTasks] = useState<TaskSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);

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

  const getPriorityColor = (pr: string) => {
    switch (pr) {
      case 'CRITICAL':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'HIGH':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'MEDIUM':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getColumnColor = (status: TaskStatus) => {
    switch (status) {
      case 'BACKLOG':
        return 'border-t-slate-400';
      case 'PENDING_DEPENDENCIES':
        return 'border-t-amber-500';
      case 'READY':
        return 'border-t-emerald-500';
      case 'IN_PROGRESS':
        return 'border-t-blue-500';
      case 'UNDER_REVIEW':
        return 'border-t-purple-500';
      case 'COMPLETED':
        return 'border-t-emerald-600';
      default:
        return 'border-t-slate-300';
    }
  };

  // Filter tasks in board by search query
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

  // Calculate Metrics
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.status === 'COMPLETED').length;
  const inProgressTasks = allTasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const underReviewTasks = allTasks.filter((t) => t.status === 'UNDER_REVIEW').length;
  const readyTasks = allTasks.filter((t) => t.status === 'READY').length;
  const pendingDepTasks = allTasks.filter((t) => t.status === 'PENDING_DEPENDENCIES').length;

  return (
    <div className="space-y-6">
      {/* Top Banner / Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Tasks</span>
          <div className="text-xl font-bold text-slate-900 mt-1">{totalTasks}</div>
        </div>
        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
          <span className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">Pending Deps</span>
          <div className="text-xl font-bold text-amber-600 mt-1">{pendingDepTasks}</div>
        </div>
        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
          <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Ready Exec</span>
          <div className="text-xl font-bold text-emerald-600 mt-1">{readyTasks}</div>
        </div>
        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
          <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider">In Progress</span>
          <div className="text-xl font-bold text-blue-600 mt-1">{inProgressTasks}</div>
        </div>
        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
          <span className="text-[11px] font-semibold text-purple-600 uppercase tracking-wider">Under Review</span>
          <div className="text-xl font-bold text-purple-600 mt-1">{underReviewTasks}</div>
        </div>
        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
          <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Completed</span>
          <div className="text-xl font-bold text-emerald-600 mt-1">
            {completedTasks} <span className="text-xs text-slate-500 font-normal">({totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0}%)</span>
          </div>
        </div>
      </div>

      {/* Control Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 border border-slate-200 rounded-2xl shadow-sm">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Project Selector */}
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-700">
            <Folder className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <select
              value={selectedProjectId || ''}
              onChange={(e) => setSelectedProjectId(e.target.value || null)}
              className="bg-transparent text-slate-900 focus:outline-none cursor-pointer font-medium"
            >
              <option value="" className="bg-white text-slate-800">All Enterprise Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id} className="bg-white text-slate-900">
                  {p.name} ({p.progress_percentage}%)
                </option>
              ))}
            </select>
          </div>

          {/* Search Bar */}
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-700 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks, agents..."
              className="bg-transparent text-slate-900 placeholder-slate-400 focus:outline-none text-xs w-full"
            />
          </div>

          <button
            onClick={loadData}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition border border-slate-200"
            title="Refresh Board"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsProjectModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition border border-slate-200"
          >
            <FolderKanban className="w-4 h-4 text-blue-600" />
            Projects ({projects.length})
          </button>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl font-medium">
          {error}
        </div>
      )}

      {/* Kanban Lane Grid */}
      {loading ? (
        <div className="p-16 text-center text-slate-500 text-sm bg-white border border-slate-200 rounded-2xl shadow-sm">Loading enterprise Kanban board...</div>
      ) : !board || !filteredColumns ? (
        <div className="p-16 text-center text-slate-500 text-sm bg-white border border-slate-200 rounded-2xl shadow-sm">No task board data available.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4 items-start">
          {filteredColumns.map((col) => (
            <div
              key={col.status}
              className={`bg-slate-100/70 border border-slate-200 rounded-2xl p-3 space-y-3 border-t-4 ${getColumnColor(
                col.status
              )} flex flex-col min-h-[500px] shadow-sm`}
            >
              {/* Lane Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 tracking-wide">{col.label}</span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-slate-700 border border-slate-200 shadow-sm">
                  {col.count}
                </span>
              </div>

              {/* Task Cards */}
              <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[700px] pr-0.5">
                {col.tasks.length === 0 ? (
                  <div className="p-6 text-center text-[11px] text-slate-400 italic">No tasks</div>
                ) : (
                  col.tasks.map((task) => (
                    <div
                      key={task.id}
                      onClick={() => handleCardClick(task.id)}
                      className="p-3 bg-white hover:border-blue-400 border border-slate-200 rounded-xl cursor-pointer transition shadow-sm hover:shadow-md space-y-2.5 group"
                    >
                      {/* Priority and Project Pill */}
                      <div className="flex items-center justify-between gap-1 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getPriorityColor(
                            task.priority
                          )}`}
                        >
                          {task.priority}
                        </span>
                        {task.project_name && (
                          <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 truncate max-w-[120px] font-medium">
                            {task.project_name}
                          </span>
                        )}
                      </div>

                      {/* Title */}
                      <h4 className="text-xs font-bold text-slate-900 group-hover:text-blue-600 transition leading-snug line-clamp-2">
                        {task.title}
                      </h4>

                      {/* Blocking Dependencies Warning */}
                      {task.unsatisfied_dependencies_count > 0 && (
                        <div className="flex items-center gap-1.5 text-[10px] text-amber-800 bg-amber-50 px-2 py-1 rounded-md border border-amber-200 font-medium">
                          <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                          <span>{task.unsatisfied_dependencies_count} unmet dependency(ies)</span>
                        </div>
                      )}

                      {/* Footer: Agent & Tags */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                        {task.assigned_agent_callsign ? (
                          <span className="text-blue-700 font-mono text-[10px] font-bold truncate max-w-[110px]">
                            @{task.assigned_agent_callsign}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[10px] italic">Unassigned</span>
                        )}

                        <div className="flex items-center gap-1.5">
                          {task.requires_approval && (
                            <span title="Requires Founder Approval">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            </span>
                          )}
                          {task.has_output_artifacts && (
                            <span title="Deliverables Attached">
                              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                            </span>
                          )}
                          {task.deadline && (
                            <span className="text-[10px] text-slate-400 font-medium">
                              {new Date(task.deadline).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })}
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
