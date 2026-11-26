import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Briefcase,
  CheckCircle2,
  Clock,
  FolderKanban,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  ArrowUpRight,
  Zap,
  AlertOctagon,
} from 'lucide-react';
import { commandCenterApi } from '../../api/commandCenterApi';
import {
  ActivityFeedItem,
  ExecutiveOverviewResponse,
  PendingApprovalItem,
} from '../../types/commandCenter';
import { AgentSummary } from '../../types/agent';
import { TaskSummary } from '../../types/task';
import { AppRoute } from '../../types/navigation';
import { CommandBar } from './CommandBar';
import { useEnterpriseRealtime } from '../../realtime/useEnterpriseRealtime';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  KpiSkeleton,
  Modal,
  ProgressBar,
  CardSkeleton,
} from '../ui';
import { WorkforceDistributionChart } from '../charts/WorkforceDistributionChart';
import { TaskPipelineChart } from '../charts/TaskPipelineChart';
import { DepartmentBarChart } from '../charts/DepartmentBarChart';
import { getPriorityClasses, getTaskStatusMeta } from '../../utils/status';
import { toast } from '../../stores/useToastStore';

interface CEOCommandCenterProps {
  enterpriseId: string;
  enterpriseName: string;
  userFullName?: string;
  agents?: AgentSummary[];
  tasks?: TaskSummary[];
  onOpenCreateTask?: () => void;
  onNavigate?: (route: AppRoute) => void;
  onInspectTask?: (taskId: string) => void;
  onDataMutated?: () => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export const CEOCommandCenter: React.FC<CEOCommandCenterProps> = ({
  enterpriseId,
  enterpriseName,
  userFullName,
  agents = [],
  tasks = [],
  onOpenCreateTask,
  onNavigate,
  onInspectTask,
  onDataMutated,
}) => {
  const [overview, setOverview] = useState<ExecutiveOverviewResponse | null>(null);
  const [approvals, setApprovals] = useState<PendingApprovalItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [pauseLoading, setPauseLoading] = useState(false);
  const [approvalActionLoading, setApprovalActionLoading] = useState<string | null>(null);

  // Decision Modal State
  const [selectedApproval, setSelectedApproval] = useState<PendingApprovalItem | null>(null);
  const [decisionType, setDecisionType] = useState<'APPROVE' | 'REJECT' | 'MODIFY'>('APPROVE');
  const [decisionComment, setDecisionComment] = useState('');
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);

  // Pause Confirmation Modal State
  const [isPauseConfirmOpen, setIsPauseConfirmOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState('');

  const commandInputRef = useRef<HTMLInputElement>(null);

  const { on: onRealtimeEvent, onAny: onAnyRealtimeEvent } = useEnterpriseRealtime(enterpriseId);

  useEffect(() => {
    const unsubAppr = onRealtimeEvent('APPROVAL_DECIDED', async () => {
      try {
        const apprs = await commandCenterApi.getApprovals(enterpriseId);
        setApprovals(apprs);
      } catch (e) {
        console.error(e);
      }
    });

    const unsubApprReq = onRealtimeEvent('APPROVAL_REQUESTED', async () => {
      try {
        const apprs = await commandCenterApi.getApprovals(enterpriseId);
        setApprovals(apprs);
      } catch (e) {
        console.error(e);
      }
    });

    const unsubPause = onRealtimeEvent('ENTERPRISE_PAUSED', () => {
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              business_health: {
                ...prev.business_health,
                system_operational_state: 'PAUSED_BY_FOUNDER',
              },
            }
          : prev
      );
    });

    const unsubResume = onRealtimeEvent('ENTERPRISE_RESUMED', () => {
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              business_health: {
                ...prev.business_health,
                system_operational_state: 'ACTIVE',
              },
            }
          : prev
      );
    });

    const unsubAny = onAnyRealtimeEvent((event) => {
      setOverview((prev) => {
        if (!prev) return prev;
        const newFeedItem: ActivityFeedItem = {
          id: event.id,
          source_type: 'REALTIME',
          actor_type: event.actor_type,
          actor_name: event.actor_type === 'CEO' ? 'Founder CEO' : event.actor_type || 'System',
          action: event.event_type.replace(/_/g, ' '),
          description:
            event.payload?.reason ||
            event.payload?.title ||
            event.payload?.action ||
            `${event.event_type} event recorded.`,
          entity_type: event.entity_type,
          entity_id: event.entity_id,
          timestamp: event.created_at,
          metadata: event.payload,
        };
        if (prev.recent_activity.some((a) => a.id === event.id)) return prev;
        return {
          ...prev,
          recent_activity: [newFeedItem, ...prev.recent_activity].slice(0, 50),
        };
      });
    });

    return () => {
      unsubAppr();
      unsubApprReq();
      unsubPause();
      unsubResume();
      unsubAny();
    };
  }, [enterpriseId, onRealtimeEvent, onAnyRealtimeEvent]);

  const loadAllData = async () => {
    try {
      setLoading(true);
      const [ov, apprs] = await Promise.all([
        commandCenterApi.getOverview(enterpriseId),
        commandCenterApi.getApprovals(enterpriseId),
      ]);
      setOverview(ov);
      setApprovals(apprs);
      onDataMutated?.();
    } catch (err) {
      console.error('Failed to load executive command center:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [enterpriseId]);

  const handleTogglePause = async () => {
    if (!overview) return;
    setPauseLoading(true);
    try {
      const isPausedNow =
        overview.business_health.system_operational_state === 'PAUSED_BY_FOUNDER';
      await commandCenterApi.toggleCompanyPause(
        enterpriseId,
        !isPausedNow,
        pauseReason || undefined
      );
      if (isPausedNow) {
        toast.success('Operations resumed', 'AI workforce restored to active standby.');
      } else {
        toast.warning('Operations paused', 'Autonomous agent executions halted.');
      }
      setIsPauseConfirmOpen(false);
      setPauseReason('');
      await loadAllData();
    } catch (err) {
      toast.error('Operation failed', 'Unable to update operational status.');
      console.error('Failed to toggle enterprise operations:', err);
    } finally {
      setPauseLoading(false);
    }
  };

  const handleApplyDecision = async () => {
    if (!selectedApproval) return;
    setApprovalActionLoading(selectedApproval.id);
    try {
      await commandCenterApi.decideApproval(enterpriseId, selectedApproval.id, {
        decision: decisionType,
        comment: decisionComment,
      });
      toast.success(
        decisionType === 'APPROVE' ? 'Approval granted' : 'Decision submitted',
        selectedApproval.title
      );
      setIsDecisionModalOpen(false);
      setSelectedApproval(null);
      setDecisionComment('');
      await loadAllData();
    } catch (err) {
      toast.error('Approval decision failed', 'Please verify approval state and retry.');
      console.error('Approval decision failed:', err);
    } finally {
      setApprovalActionLoading(null);
    }
  };

  // Authentic agent & task counts derived from real backend payloads
  const metrics = useMemo(() => {
    const wf = overview?.workforce_statistics;
    const totalAgents = wf?.total_agents ?? agents.length;
    const activeAgents =
      agents.length > 0
        ? agents.filter((a) => ['ACTIVE', 'REASONING', 'EXECUTING_TOOL'].includes(a.status)).length
        : wf?.active_agents ?? 0;
    const idleAgents =
      agents.length > 0
        ? agents.filter((a) => ['IDLE', 'CREATED'].includes(a.status)).length
        : Math.max(0, (wf?.active_agents ?? 0));
    const blockedAgents =
      agents.length > 0
        ? agents.filter((a) => ['PAUSED', 'FAILED', 'TERMINATED', 'BLOCKED'].includes(a.status)).length
        : (wf?.paused_agents ?? 0) + (wf?.failed_agents ?? 0);

    const activeProjects = overview?.project_progress.filter(
      (p) => p.status !== 'COMPLETED' && p.status !== 'CANCELLED'
    ).length ?? overview?.project_progress.length ?? 0;

    return { totalAgents, activeAgents, idleAgents, blockedAgents, activeProjects };
  }, [overview, agents]);

  const attentionTasks = useMemo(() => {
    return tasks.filter(
      (t) => t.status === 'BLOCKED' || t.status === 'UNDER_REVIEW' || t.status === 'PENDING_DEPENDENCIES'
    );
  }, [tasks]);

  const firstName = userFullName ? userFullName.split(' ')[0] : 'Founder';

  if (loading && !overview) {
    return (
      <div className="space-y-6 animate-fadeIn">
        <div className="h-24 bg-white border border-slate-200/90 rounded-2xl p-6 shadow-card" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (!overview) {
    return (
      <EmptyState
        icon={<Briefcase className="w-6 h-6" />}
        title="Executive telemetry unavailable"
        description="Unable to load live metrics for this enterprise right now. Verify backend connectivity and try refreshing."
        primaryAction={{
          label: 'Retry Loading',
          icon: <RefreshCw className="w-3.5 h-3.5" />,
          onClick: loadAllData,
        }}
      />
    );
  }

  const isPaused =
    overview.business_health.system_operational_state === 'PAUSED_BY_FOUNDER';

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Personalized Greeting & Quick Controls */}
      <Card padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-indigo-600">{enterpriseName}</span>
              <span className="text-slate-300">•</span>
              <Badge tone="neutral">{overview.stage} Stage</Badge>
              <Badge
                tone={isPaused ? 'warning' : 'success'}
                dot
                pulse={!isPaused}
              >
                {isPaused ? 'Operations Paused' : 'Operations Active'}
              </Badge>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {getGreeting()}, {firstName}
            </h1>
            <p className="text-xs text-slate-500">
              Here is the live operational health across your autonomous departments, AI workforce, and projects.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenCreateTask && (
              <Button
                variant="primary"
                size="md"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={onOpenCreateTask}
              >
                Create Task
              </Button>
            )}
            <Button
              variant="outline"
              size="md"
              leftIcon={<Terminal className="w-3.5 h-3.5 text-indigo-600" />}
              onClick={() => {
                commandInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => commandInputRef.current?.focus(), 200);
              }}
            >
              Command AI
            </Button>
            <Button
              variant={isPaused ? 'success' : 'secondary'}
              size="md"
              leftIcon={isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              onClick={() => setIsPauseConfirmOpen(true)}
            >
              {isPaused ? 'Resume' : 'Pause'}
            </Button>
            <Button
              variant="ghost"
              size="md"
              onClick={loadAllData}
              title="Refresh telemetry"
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            />
          </div>
        </div>
      </Card>

      {/* Visual KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <Card hoverable onClick={() => onNavigate?.('EMPLOYEES')}>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Total Agents</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <Bot className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            {metrics.totalAgents}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Staffed in {overview.department_performance.length} depts
          </div>
        </Card>

        <Card hoverable onClick={() => onNavigate?.('EMPLOYEES')}>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Active Agents</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            {metrics.activeAgents}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Working on execution
          </div>
        </Card>

        <Card hoverable onClick={() => onNavigate?.('EMPLOYEES')}>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Idle Agents</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            {metrics.idleAgents}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            Ready for delegation
          </div>
        </Card>

        <Card hoverable onClick={() => onNavigate?.('EMPLOYEES')}>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Blocked / Paused</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
              <AlertOctagon className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            {metrics.blockedAgents}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            {overview.business_health.tasks_blocked} tasks blocked
          </div>
        </Card>

        <Card hoverable onClick={() => onNavigate?.('TASKS')}>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Active Projects</span>
            <div className="w-8 h-8 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-600">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            {metrics.activeProjects}
          </div>
          <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
            {overview.business_health.tasks_completed}/{overview.business_health.tasks_total} tasks done
          </div>
        </Card>

        <Card hoverable onClick={() => onNavigate?.('APPROVALS')}>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Pending Approvals</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            {approvals.length}
          </div>
          <div className="mt-2 text-[11px] text-amber-700 font-medium flex items-center gap-1">
            {approvals.length > 0 ? 'Requires CEO review' : 'All sign-offs clear'}
          </div>
        </Card>
      </div>

      {/* Natural Language Command AI Bar */}
      <CommandBar
        enterpriseId={enterpriseId}
        onActionExecuted={loadAllData}
        inputRef={commandInputRef}
      />

      {/* Charts Row: Workforce Distribution & Task Execution Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <WorkforceDistributionChart
          agents={agents}
          onActionClick={() => onNavigate?.('EMPLOYEES')}
        />
        <TaskPipelineChart
          tasks={tasks}
          onCreateTask={onOpenCreateTask}
        />
      </div>

      {/* Department Overview */}
      <DepartmentBarChart
        departments={overview.department_performance}
        onNavigateOrg={() => onNavigate?.('ORGANIZATION')}
      />

      {/* Lower Split: Projects + Attention / Approvals (Left) & Activity Feed (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          {/* Pending Approvals */}
          <Card>
            <CardHeader
              title={`Pending Approvals (${approvals.length})`}
              subtitle="Governance thresholds and autonomous workflow reviews awaiting authorization"
              icon={<ShieldAlert className="w-4 h-4 text-amber-600" />}
              action={
                onNavigate && approvals.length > 0 ? (
                  <Button
                    variant="ghost"
                    size="xs"
                    rightIcon={<ArrowUpRight className="w-3.5 h-3.5" />}
                    onClick={() => onNavigate('APPROVALS')}
                  >
                    View Inbox
                  </Button>
                ) : undefined
              }
            />

            <div className="mt-4">
              {approvals.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-800">No pending executive approvals</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    All agent operations are currently within authorized governance limits.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {approvals.slice(0, 4).map((appr) => (
                    <div
                      key={appr.id}
                      className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <Badge tone="indigo">{appr.approval_type}</Badge>
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {appr.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2">{appr.description}</p>
                        <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-500">
                          <span>
                            By <strong className="text-slate-800">{appr.requested_by}</strong>
                          </span>
                          <span>•</span>
                          <span>
                            Priority <strong className="text-amber-700">{appr.priority}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setSelectedApproval(appr);
                            setDecisionType('REJECT');
                            setIsDecisionModalOpen(true);
                          }}
                        >
                          Reject
                        </Button>
                        <Button
                          variant="success"
                          size="xs"
                          onClick={() => {
                            setSelectedApproval(appr);
                            setDecisionType('APPROVE');
                            setIsDecisionModalOpen(true);
                          }}
                        >
                          Approve
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Project Progress Cards */}
          <Card>
            <CardHeader
              title={`Project Progress (${overview.project_progress.length})`}
              subtitle="Active initiatives, budget utilization, and task milestones"
              icon={<Briefcase className="w-4 h-4 text-indigo-600" />}
              action={
                onNavigate ? (
                  <Button
                    variant="ghost"
                    size="xs"
                    rightIcon={<ArrowUpRight className="w-3.5 h-3.5" />}
                    onClick={() => onNavigate('TASKS')}
                  >
                    Open Board
                  </Button>
                ) : undefined
              }
            />

            <div className="mt-4">
              {overview.project_progress.length === 0 ? (
                <EmptyState
                  compact
                  icon={<FolderKanban className="w-6 h-6" />}
                  title="No active projects yet"
                  description="Group cross-departmental tasks into structured initiatives to monitor deliverables and budget burn."
                  primaryAction={
                    onNavigate
                      ? { label: 'Go to Projects & Tasks', onClick: () => onNavigate('TASKS') }
                      : undefined
                  }
                  className="border-dashed bg-slate-50/50 shadow-none"
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {overview.project_progress.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => onNavigate?.('TASKS')}
                      className="p-4 bg-white border border-slate-200/90 rounded-xl space-y-3 hover:border-indigo-300 hover:shadow-card transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-900 truncate">{p.name}</h4>
                        <Badge tone={p.status === 'COMPLETED' ? 'success' : 'indigo'}>
                          {p.status}
                        </Badge>
                      </div>

                      <ProgressBar
                        value={p.completion_percentage}
                        label={`${p.tasks_completed} of ${p.tasks_total} tasks`}
                        showLabel
                        tone={p.completion_percentage >= 100 ? 'emerald' : 'indigo'}
                      />

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 tabular-nums">
                        <span>
                          Budget:{' '}
                          <strong className="text-slate-800">
                            ${p.budget_spent.toLocaleString()}
                          </strong>{' '}
                          / ${p.budget_allocated.toLocaleString()}
                        </span>
                        {p.target_deadline && (
                          <span>Due {new Date(p.target_deadline).toLocaleDateString()}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Tasks Requiring Attention */}
          <Card>
            <CardHeader
              title={`Tasks Requiring Attention (${attentionTasks.length})`}
              subtitle="Blocked prerequisites or tasks awaiting review"
              icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
            />

            <div className="mt-4">
              {attentionTasks.length === 0 ? (
                <div className="p-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center text-xs text-slate-500">
                  No blocked tasks or review bottlenecks right now.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                  {attentionTasks.slice(0, 5).map((task) => {
                    const statusMeta = getTaskStatusMeta(task.status);
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onInspectTask?.(task.id)}
                        className="w-full text-left px-4 py-3 bg-white hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${getPriorityClasses(
                                task.priority
                              )}`}
                            >
                              {task.priority}
                            </span>
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {task.title}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {task.assigned_agent_name
                              ? `Assigned to ${task.assigned_agent_name} (${task.assigned_agent_callsign})`
                              : 'Unassigned'}
                          </div>
                        </div>
                        <Badge tone={statusMeta.tone} dot>
                          {statusMeta.label}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Right Column: Recent Activity Timeline & Agent Activity Feed */}
        <div className="space-y-6">
          <Card className="h-full flex flex-col">
            <CardHeader
              title="Recent Activity Timeline"
              subtitle="Live executive and agent audit events"
              icon={<Activity className="w-4 h-4 text-emerald-600" />}
              action={<Badge tone="success" dot pulse>Live</Badge>}
            />

            <div className="mt-5 flex-1">
              {overview.recent_activity.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Activity className="w-5 h-5" />}
                  title="No company activity yet"
                  description="Your enterprise timeline will populate automatically as agents execute tasks and log events."
                  className="border-dashed bg-slate-50/50 shadow-none"
                />
              ) : (
                <div className="relative pl-5 space-y-5 max-h-[780px] overflow-y-auto pr-1">
                  {/* Vertical timeline rail */}
                  <div className="absolute left-2 top-2 bottom-2 w-px bg-slate-200" />

                  {overview.recent_activity.map((item) => (
                    <div key={item.id} className="relative group">
                      <span
                        className={`absolute -left-[15px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-white ${
                          item.actor_type === 'CEO' ? 'bg-amber-500' : 'bg-indigo-500'
                        }`}
                      />
                      <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/80 group-hover:border-slate-300 transition-colors space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Avatar name={item.actor_name} size="xs" />
                            <span className="text-[11px] font-semibold text-slate-900 truncate">
                              {item.actor_name}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                            {new Date(item.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">{item.description}</p>
                        <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wide">
                          {item.action}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Decision Modal */}
      <Modal
        isOpen={isDecisionModalOpen && Boolean(selectedApproval)}
        onClose={() => setIsDecisionModalOpen(false)}
        maxWidth="md"
        title={decisionType === 'APPROVE' ? 'Approve Deliverable' : 'Reject or Request Revisions'}
        subtitle={selectedApproval?.title}
        icon={<ShieldCheck className="w-4 h-4 text-indigo-600" />}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsDecisionModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={decisionType === 'APPROVE' ? 'success' : 'danger'}
              size="sm"
              loading={Boolean(approvalActionLoading)}
              onClick={handleApplyDecision}
            >
              Confirm {decisionType}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            {decisionType === 'APPROVE' ? 'Approval Commentary (Optional)' : 'Feedback & Reason'}
          </label>
          <textarea
            rows={3}
            placeholder={
              decisionType === 'APPROVE'
                ? 'e.g. Approved for production deployment.'
                : 'Specify exact changes or reasons for rejection...'
            }
            value={decisionComment}
            onChange={(e) => setDecisionComment(e.target.value)}
            className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
      </Modal>

      {/* Pause Confirmation Modal */}
      <Modal
        isOpen={isPauseConfirmOpen}
        onClose={() => setIsPauseConfirmOpen(false)}
        maxWidth="md"
        title={isPaused ? 'Resume Company Operations?' : 'Pause Company Operations?'}
        icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsPauseConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={isPaused ? 'success' : 'danger'}
              size="sm"
              loading={pauseLoading}
              onClick={handleTogglePause}
            >
              {isPaused ? 'Resume Operations' : 'Pause All Operations'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            {isPaused
              ? 'Resuming operations restores all paused AI employees back to active standby and enables autonomous workflow progression.'
              : 'Pausing immediately places autonomous AI employees on standby and halts active task runs across the workspace.'}
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Audit Note (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Scheduled governance review"
              value={pauseReason}
              onChange={(e) => setPauseReason(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};
