import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Sparkles,
  Search,
  Filter,
  Users,
  Shield,
  Crown,
  Cpu,
  RotateCcw,
  AlertCircle,
  LayoutGrid,
  List,
  Pause,
  Play,
  MessageSquare,
  ArrowUpRight,
} from 'lucide-react';
import { AgentSummary, AgentProvisionRequest } from '../../types/agent';
import { TaskSummary } from '../../types/task';
import { agentApi } from '../../api/agentApi';
import { taskApi } from '../../api/taskApi';
import { AgentDetailModal } from './AgentDetailModal';
import { ProvisionAgentsModal } from './ProvisionAgentsModal';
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
import { getAgentStatusMeta, getDepartmentAccent } from '../../utils/status';
import { toast } from '../../stores/useToastStore';

interface AgentDirectoryProps {
  enterpriseId: string;
  enterpriseName: string;
  hasApprovedOrg: boolean;
  onNavigateToOrg?: () => void;
  onMessageAgent?: (agentId: string, agentName: string) => void;
  initialSelectedAgentId?: string | null;
}

export const AgentDirectory: React.FC<AgentDirectoryProps> = ({
  enterpriseId,
  enterpriseName,
  hasApprovedOrg,
  onNavigateToOrg,
  onMessageAgent,
  initialSelectedAgentId = null,
}) => {
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [tasks, setTasks] = useState<TaskSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & View Mode
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>('GRID');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Drawer / Modals
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(initialSelectedAgentId);
  const [isProvisionModalOpen, setIsProvisionModalOpen] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (initialSelectedAgentId) {
      setSelectedAgentId(initialSelectedAgentId);
    }
  }, [initialSelectedAgentId]);

  const loadDirectoryData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [agentList, taskList] = await Promise.all([
        agentApi.listAgents(enterpriseId),
        taskApi.listTasks(enterpriseId).catch(() => [] as TaskSummary[]),
      ]);
      setAgents(agentList);
      setTasks(taskList);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to load AI employees.');
    } finally {
      setLoading(false);
    }
  }, [enterpriseId]);

  useEffect(() => {
    loadDirectoryData();
  }, [loadDirectoryData]);

  const handleProvision = async (req: AgentProvisionRequest) => {
    setIsProvisioning(true);
    setError(null);
    try {
      const provisioned = await agentApi.provisionAgents(enterpriseId, req);
      setAgents(provisioned);
      toast.success(`Staffed ${provisioned.length} AI employees`, 'Roster provisioned from organization tree.');
      setIsProvisionModalOpen(false);
    } catch (err: any) {
      throw err;
    } finally {
      setIsProvisioning(false);
    }
  };

  const handleQuickTogglePause = async (
    e: React.MouseEvent,
    agent: AgentSummary
  ) => {
    e.stopPropagation();
    const action = agent.status === 'PAUSED' ? 'resume' : 'pause';
    setActionBusyId(agent.id);
    try {
      const updated = await agentApi.transitionLifecycle(enterpriseId, agent.id, {
        action,
        reason: `Quick ${action} from AI Employee Directory`,
      });
      setAgents((prev) =>
        prev.map((a) => (a.id === agent.id ? { ...a, status: updated.status } : a))
      );
      toast.success(`${agent.name} is now ${updated.status}`);
    } catch (err: any) {
      toast.error('Unable to update agent status', err.response?.data?.detail || err.message);
    } finally {
      setActionBusyId(null);
    }
  };

  // Map authentic task assignments & measurable task completion per agent
  const agentTaskMap = useMemo(() => {
    const map = new Map<
      string,
      { activeTask?: TaskSummary; totalAssigned: number; completedCount: number }
    >();
    tasks.forEach((t) => {
      if (!t.assigned_agent_id) return;
      const entry = map.get(t.assigned_agent_id) || {
        totalAssigned: 0,
        completedCount: 0,
      };
      entry.totalAssigned += 1;
      if (t.status === 'COMPLETED') {
        entry.completedCount += 1;
      }
      if (
        !entry.activeTask &&
        ['IN_PROGRESS', 'ASSIGNED', 'UNDER_REVIEW', 'READY'].includes(t.status)
      ) {
        entry.activeTask = t;
      }
      map.set(t.assigned_agent_id, entry);
    });
    return map;
  }, [tasks]);

  const departments = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((a) => {
      map.set(a.department_code, a.department_name);
    });
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [agents]);

  const filteredAgents = useMemo(() => {
    return agents.filter((a) => {
      const matchesSearch =
        searchQuery === '' ||
        a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.callsign.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.role_title.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesDept = selectedDept === 'ALL' || a.department_code === selectedDept;
      const matchesStatus = selectedStatus === 'ALL' || a.status === selectedStatus;
      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [agents, searchQuery, selectedDept, selectedStatus]);

  const stats = useMemo(() => {
    const total = agents.length;
    const active = agents.filter((a) =>
      ['ACTIVE', 'REASONING', 'EXECUTING_TOOL'].includes(a.status)
    ).length;
    const idle = agents.filter((a) => ['IDLE', 'CREATED'].includes(a.status)).length;
    const waiting = agents.filter((a) =>
      ['PAUSED', 'QUEUED', 'AWAITING_APPROVAL'].includes(a.status)
    ).length;
    const blocked = agents.filter((a) =>
      ['TERMINATED', 'FAILED', 'BLOCKED'].includes(a.status)
    ).length;
    return { total, active, idle, waiting, blocked };
  }, [agents]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            AI Employees Directory
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Autonomous workforce instances across {enterpriseName} departments with real task assignments and scoped privileges.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Grid / List View Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'GRID'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Grid View"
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
              title="List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadDirectoryData}
            leftIcon={<RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            onClick={() => setIsProvisionModalOpen(true)}
          >
            Provision Staff
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Workforce KPI Summary */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <Card padding="sm">
            <span className="text-[11px] font-medium text-slate-500 block">Total Employees</span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{stats.total}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-emerald-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Active / Working
            </span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{stats.active}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-slate-600 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400" /> Idle / Standby
            </span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{stats.idle}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-amber-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Waiting / Paused
            </span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{stats.waiting}</div>
          </Card>
          <Card padding="sm">
            <span className="text-[11px] font-medium text-rose-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" /> Blocked / Offline
            </span>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{stats.blocked}</div>
          </Card>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filter by name, callsign, or role title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDept('ALL')}
            className={`px-2.5 py-1 rounded-lg transition font-semibold text-[11px] ${
              selectedDept === 'ALL'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Depts
          </button>
          {departments.map((d) => (
            <button
              key={d.code}
              type="button"
              onClick={() => setSelectedDept(d.code)}
              className={`px-2.5 py-1 rounded-lg transition font-semibold text-[11px] ${
                selectedDept === d.code
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {d.code}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="IDLE">Idle</option>
            <option value="REASONING">Reasoning</option>
            <option value="EXECUTING_TOOL">Working</option>
            <option value="PAUSED">Paused</option>
            <option value="TERMINATED">Terminated</option>
          </select>
        </div>
      </Card>

      {/* Main Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : agents.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="No AI employees provisioned yet"
          description="Generate your organization chart first, then provision persistent AI employees with concrete tool privileges and reporting managers."
          secondaryAction={
            !hasApprovedOrg && onNavigateToOrg
              ? { label: 'Open Organization Chart', onClick: onNavigateToOrg }
              : undefined
          }
          primaryAction={{
            label: 'Generate & Provision Staff',
            icon: <Sparkles className="w-4 h-4" />,
            onClick: () => setIsProvisionModalOpen(true),
          }}
        />
      ) : filteredAgents.length === 0 ? (
        <EmptyState
          compact
          icon={<Search className="w-5 h-5" />}
          title="No matching AI employees"
          description="Try clearing your search query or switching department/status filters."
          primaryAction={{
            label: 'Reset Filters',
            onClick: () => {
              setSearchQuery('');
              setSelectedDept('ALL');
              setSelectedStatus('ALL');
            },
          }}
        />
      ) : viewMode === 'GRID' ? (
        /* GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredAgents.map((agent) => {
            const statusMeta = getAgentStatusMeta(agent.status);
            const deptAccent = getDepartmentAccent(agent.department_code);
            const taskInfo = agentTaskMap.get(agent.id);
            const completionPct =
              taskInfo && taskInfo.totalAssigned > 0
                ? Math.round((taskInfo.completedCount / taskInfo.totalAssigned) * 100)
                : null;
            const LevelIcon =
              agent.role_level === 'EXECUTIVE'
                ? Crown
                : agent.role_level === 'MANAGERIAL'
                ? Shield
                : Cpu;

            return (
              <Card
                key={agent.id}
                hoverable
                onClick={() => setSelectedAgentId(agent.id)}
                className="flex flex-col justify-between space-y-4 group"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={agent.name}
                      src={agent.avatar_url}
                      status={agent.status}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 text-sm group-hover:text-indigo-600 transition-colors truncate">
                        {agent.name}
                      </h4>
                      <p className="text-xs text-slate-500 truncate">{agent.role_title}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="font-mono text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 font-semibold">
                          {agent.callsign}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${deptAccent.bg} ${deptAccent.text} ${deptAccent.border}`}
                        >
                          {agent.department_name || agent.department_code}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Badge tone={statusMeta.tone} dot pulse={statusMeta.pulse}>
                    {statusMeta.label}
                  </Badge>
                </div>

                {/* Current Task & Progress */}
                <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 font-medium">Current Task</span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                      <LevelIcon className="w-3 h-3 text-indigo-600" />
                      {agent.role_level}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-800 truncate">
                    {taskInfo?.activeTask
                      ? taskInfo.activeTask.title
                      : 'Standby — No task actively assigned'}
                  </p>
                  {completionPct !== null && (
                    <ProgressBar
                      value={completionPct}
                      size="xs"
                      showLabel
                      label={`${taskInfo!.completedCount}/${taskInfo!.totalAssigned} tasks`}
                      tone="indigo"
                    />
                  )}
                </div>

                {/* Footer: Manager + Quick Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 truncate">
                    Manager:{' '}
                    <strong className="text-slate-800">
                      {agent.supervisor_name || 'Founder / CEO'}
                    </strong>
                  </span>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {agent.status !== 'TERMINATED' && (
                      <button
                        type="button"
                        disabled={actionBusyId === agent.id}
                        onClick={(e) => handleQuickTogglePause(e, agent)}
                        title={agent.status === 'PAUSED' ? 'Resume agent' : 'Pause agent'}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 border border-transparent hover:border-indigo-200 transition-colors"
                      >
                        {agent.status === 'PAUSED' ? (
                          <Play className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Pause className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    {onMessageAgent && (
                      <button
                        type="button"
                        onClick={() => onMessageAgent(agent.id, agent.name)}
                        title="Direct Message"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 border border-transparent hover:border-indigo-200 transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedAgentId(agent.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-indigo-600 hover:bg-indigo-50 font-semibold transition-colors"
                    >
                      Profile <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        /* LIST / TABLE VIEW */
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Current Task</th>
                  <th className="py-3 px-4">Manager</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAgents.map((agent) => {
                  const statusMeta = getAgentStatusMeta(agent.status);
                  const deptAccent = getDepartmentAccent(agent.department_code);
                  const taskInfo = agentTaskMap.get(agent.id);

                  return (
                    <tr
                      key={agent.id}
                      onClick={() => setSelectedAgentId(agent.id)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={agent.name} status={agent.status} size="sm" />
                          <div>
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              {agent.name}
                              <span className="text-[10px] font-mono text-slate-500">
                                {agent.callsign}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">{agent.role_title}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${deptAccent.bg} ${deptAccent.text} ${deptAccent.border}`}
                        >
                          {agent.department_name || agent.department_code}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <Badge tone={statusMeta.tone} dot pulse={statusMeta.pulse}>
                          {statusMeta.label}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 max-w-[240px]">
                        <span className="truncate block text-slate-700">
                          {taskInfo?.activeTask ? taskInfo.activeTask.title : 'Standby'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {agent.supervisor_name || 'Founder / CEO'}
                      </td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {agent.status !== 'TERMINATED' && (
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={(e) => handleQuickTogglePause(e, agent)}
                            >
                              {agent.status === 'PAUSED' ? 'Resume' : 'Pause'}
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => setSelectedAgentId(agent.id)}
                          >
                            Open
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Slide-Over Employee Profile Drawer */}
      <AgentDetailModal
        enterpriseId={enterpriseId}
        agentId={selectedAgentId}
        isOpen={Boolean(selectedAgentId)}
        onClose={() => setSelectedAgentId(null)}
        onAgentUpdated={loadDirectoryData}
        onSelectAgent={(newId) => setSelectedAgentId(newId)}
        onMessageAgent={onMessageAgent}
      />

      <ProvisionAgentsModal
        isOpen={isProvisionModalOpen}
        onClose={() => setIsProvisionModalOpen(false)}
        onProvision={handleProvision}
        isLoading={isProvisioning}
      />
    </div>
  );
};
