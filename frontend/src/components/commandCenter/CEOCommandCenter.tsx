import React, { useState, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  Layers,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Building,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { commandCenterApi } from '../../api/commandCenterApi';
import {
  ActivityFeedItem,
  ExecutiveOverviewResponse,
  PendingApprovalItem,
} from '../../types/commandCenter';
import { CommandBar } from './CommandBar';
import { useEnterpriseRealtime } from '../../realtime/useEnterpriseRealtime';

interface CEOCommandCenterProps {
  enterpriseId: string;
  enterpriseName: string;
}

export const CEOCommandCenter: React.FC<CEOCommandCenterProps> = ({
  enterpriseId,
  enterpriseName,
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

  const { status: realtimeStatus, on: onRealtimeEvent, onAny: onAnyRealtimeEvent } = useEnterpriseRealtime(enterpriseId);

  useEffect(() => {
    // 1. Approvals update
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

    // 2. Pause / Resume live update
    const unsubPause = onRealtimeEvent('ENTERPRISE_PAUSED', () => {
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          business_health: {
            ...prev.business_health,
            system_operational_state: 'PAUSED_BY_FOUNDER',
          },
        };
      });
    });

    const unsubResume = onRealtimeEvent('ENTERPRISE_RESUMED', () => {
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          business_health: {
            ...prev.business_health,
            system_operational_state: 'ACTIVE',
          },
        };
      });
    });

    // 3. Activity Feed prepend
    const unsubAny = onAnyRealtimeEvent((event) => {
      setOverview((prev) => {
        if (!prev) return prev;
        const newFeedItem: ActivityFeedItem = {
          id: event.id,
          source_type: 'REALTIME',
          actor_type: event.actor_type,
          actor_name: event.actor_type === 'CEO' ? 'Founder CEO' : (event.actor_type || 'System'),
          action: event.event_type.replace(/_/g, ' '),
          description:
            event.payload?.reason ||
            event.payload?.title ||
            event.payload?.action ||
            `${event.event_type} event recorded.`,
          entity_type: event.entity_type,
          entity_id: event.entity_id,
          timestamp: event.created_at,
          metadata: event.payload || {},
        };
        return {
          ...prev,
          recent_activity: [newFeedItem, ...(prev.recent_activity || []).slice(0, 24)],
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

  useEffect(() => {
    loadAllData();
  }, [enterpriseId]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [overviewData, approvalsData] = await Promise.all([
        commandCenterApi.getOverview(enterpriseId),
        commandCenterApi.getApprovals(enterpriseId),
      ]);
      setOverview(overviewData);
      setApprovals(approvalsData);
    } catch (err) {
      console.error('Failed to load command center data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePause = async () => {
    if (!overview) return;
    const isCurrentlyPaused =
      overview.business_health.system_operational_state === 'PAUSED_BY_FOUNDER';

    setPauseLoading(true);
    try {
      await commandCenterApi.toggleCompanyPause(
        enterpriseId,
        !isCurrentlyPaused,
        pauseReason || undefined
      );
      setIsPauseConfirmOpen(false);
      setPauseReason('');
      await loadAllData();
    } catch (err) {
      console.error('Failed to toggle company pause state:', err);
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
        comment: decisionComment.trim() || undefined,
      });
      setIsDecisionModalOpen(false);
      setSelectedApproval(null);
      setDecisionComment('');
      await loadAllData();
    } catch (err) {
      console.error('Failed to apply approval decision:', err);
    } finally {
      setApprovalActionLoading(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="py-24 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
        <RefreshCw className="w-5 h-5 animate-spin text-blue-500" />
        Loading real-time executive command telemetry...
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="py-16 text-center text-slate-500 text-xs">
        Executive telemetry unavailable. Ensure enterprise configuration is complete.
      </div>
    );
  }

  const isPaused =
    overview.business_health.system_operational_state === 'PAUSED_BY_FOUNDER';

  return (
    <div className="space-y-6">
      {/* Top Executive Header & Company-Wide Pause Control */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-black text-slate-900 tracking-tight">
                  {enterpriseName} Command Center
                </h1>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono font-semibold">
                  {overview.stage} Stage
                </span>
                {realtimeStatus === 'CONNECTED' ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <Wifi className="w-3 h-3 text-emerald-600" />
                    Live Stream
                  </span>
                ) : realtimeStatus === 'RECONNECTING' ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span>
                    Reconnecting...
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                    <WifiOff className="w-3 h-3 text-slate-500" />
                    Offline
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Executive supervisory console, authentic workforce metrics, approval governance, and operational controls.
              </p>
            </div>
          </div>
        </div>

        {/* Global Operational State & Pause Button */}
        <div className="flex items-center gap-3">
          {/* Operational Status Pill */}
          <div
            className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
              isPaused
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            <div
              className={`w-2.5 h-2.5 rounded-full ${
                isPaused ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500 animate-pulse'
              }`}
            />
            <span>{isPaused ? 'OPERATIONS PAUSED' : 'OPERATIONS ACTIVE'}</span>
          </div>

          {/* Pause / Resume Button */}
          <button
            onClick={() => setIsPauseConfirmOpen(true)}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-sm ${
              isPaused
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-amber-600 hover:bg-amber-700 text-white'
            }`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{isPaused ? 'Resume All Operations' : 'Pause All Operations'}</span>
          </button>

          <button
            onClick={loadAllData}
            title="Refresh live metrics"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Natural-Language Executive Command Bar */}
      <CommandBar enterpriseId={enterpriseId} onActionExecuted={loadAllData} />

      {/* Core Executive KPI Cards (Real Backend Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Health Score Gauge */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Business Health
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                overview.business_health.health_status === 'EXCELLENT'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : overview.business_health.health_status === 'HEALTHY'
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {overview.business_health.health_status}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 font-mono">
              {overview.business_health.overall_score}
            </span>
            <span className="text-xs text-slate-400 font-bold">/ 100</span>
          </div>

          <div className="mt-3 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100 pt-2">
            <span>Completion Rate:</span>
            <span className="font-semibold text-slate-800">
              {overview.business_health.task_completion_rate}%
            </span>
          </div>
        </div>

        {/* Workforce Overview */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              AI Workforce
            </span>
            <Bot className="w-4 h-4 text-blue-600" />
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 font-mono">
              {overview.workforce_statistics.active_agents}
            </span>
            <span className="text-xs text-slate-400 font-bold">
              / {overview.workforce_statistics.total_agents} Active
            </span>
          </div>

          <div className="mt-3 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100 pt-2">
            <span>Paused / Inactive:</span>
            <span className="font-semibold text-amber-600 font-mono">
              {overview.workforce_statistics.paused_agents}
            </span>
          </div>
        </div>

        {/* Task Throughput */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Task Throughput
            </span>
            <Layers className="w-4 h-4 text-indigo-600" />
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 font-mono">
              {overview.business_health.tasks_completed}
            </span>
            <span className="text-xs text-slate-400 font-bold">
              / {overview.business_health.tasks_total} Completed
            </span>
          </div>

          <div className="mt-3 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100 pt-2">
            <span>Blocked Prereqs:</span>
            <span className="font-semibold text-rose-600 font-mono">
              {overview.business_health.tasks_blocked}
            </span>
          </div>
        </div>

        {/* Capital & Burn */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Capital Utilization
            </span>
            <Coins className="w-4 h-4 text-amber-600" />
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 font-mono">
              ${overview.business_health.budget_spent.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400 font-bold truncate">
              / ${overview.business_health.budget_allocated.toLocaleString()}
            </span>
          </div>

          <div className="mt-3 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100 pt-2">
            <span>Utilization Rate:</span>
            <span className="font-semibold text-slate-800 font-mono">
              {overview.business_health.budget_utilization_rate}%
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Content: Operations & Approvals (Left 2/3) vs Activity Feed (Right 1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Pending Approvals Inbox */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Pending Executive Approvals ({approvals.length})
                </h3>
              </div>
              <span className="text-xs text-slate-500 font-medium">Autonomous thresholds & task reviews</span>
            </div>

            {approvals.length === 0 ? (
              <div className="p-8 text-center text-slate-500 border border-dashed border-slate-200 rounded-xl">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-700">No approvals pending</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Autonomous agents are operating within established governance thresholds.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {approvals.map((appr) => (
                  <div
                    key={appr.id}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 transition"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono uppercase">
                          {appr.approval_type}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{appr.title}</span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{appr.description}</p>
                      <div className="flex items-center gap-3 mt-2 text-[10px] text-slate-500 font-medium">
                        <span>Requested By: <strong className="text-slate-800">{appr.requested_by}</strong></span>
                        <span>Priority: <strong className="text-amber-700">{appr.priority}</strong></span>
                        <span>{new Date(appr.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          setSelectedApproval(appr);
                          setDecisionType('REJECT');
                          setIsDecisionModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-300 transition shadow-sm"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => {
                          setSelectedApproval(appr);
                          setDecisionType('APPROVE');
                          setIsDecisionModalOpen(true);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm"
                      >
                        Approve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Strategic Projects Progress */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Strategic Projects Progress ({overview.project_progress.length})
                </h3>
              </div>
            </div>

            {overview.project_progress.length === 0 ? (
              <div className="p-8 text-center text-slate-500 border border-dashed border-slate-200 rounded-xl text-xs font-medium">
                No active strategic initiatives recorded.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {overview.project_progress.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-900">{p.name}</h4>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-mono font-medium">
                        {p.status}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-500 mb-1 font-medium">
                        <span>Progress:</span>
                        <span className="font-bold text-slate-900">{p.completion_percentage}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full transition-all"
                          style={{ width: `${Math.min(100, p.completion_percentage)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-200">
                      <span>Tasks: <strong className="text-slate-800">{p.tasks_completed}/{p.tasks_total}</strong></span>
                      <span>Spent: <strong className="text-slate-800">${p.budget_spent.toLocaleString()}</strong> / ${p.budget_allocated.toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Department Performance */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Department Performance</h3>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3">Workforce</th>
                    <th className="py-2.5 px-3">Total Tasks</th>
                    <th className="py-2.5 px-3">Completed</th>
                    <th className="py-2.5 px-3">Blocked</th>
                    <th className="py-2.5 px-3">Completion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.department_performance.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {d.name}{' '}
                        <span className="text-[10px] text-slate-500 font-mono font-normal">({d.code})</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono">{d.agents_count} Agents</td>
                      <td className="py-2.5 px-3 font-mono">{d.tasks_total}</td>
                      <td className="py-2.5 px-3 font-mono text-emerald-700 font-semibold">{d.tasks_completed}</td>
                      <td className="py-2.5 px-3 font-mono text-rose-600 font-semibold">{d.tasks_blocked}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{d.completion_rate}%</span>
                          <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full"
                              style={{ width: `${Math.min(100, d.completion_rate)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {overview.department_performance.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-slate-500 italic">
                        No departments initialized yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Live Executive Activity Feed (1 Col) */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Live Executive Activity Feed</h3>
              </div>
              <span className="text-[10px] text-slate-500 font-mono font-medium">Real-time DB Events</span>
            </div>

            {overview.recent_activity.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs italic">
                No activity logged yet.
              </div>
            ) : (
              <div className="space-y-3 max-h-[750px] overflow-y-auto pr-1">
                {overview.recent_activity.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1 hover:border-slate-300 transition"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span
                        className={`font-bold px-1.5 py-0.5 rounded uppercase font-mono ${
                          item.actor_type === 'CEO'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {item.actor_name}
                      </span>
                      <span className="text-slate-500 flex items-center gap-1 font-medium">
                        <Clock className="w-3 h-3" />
                        {new Date(item.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <p className="text-slate-800 font-medium leading-relaxed">{item.description}</p>
                    <div className="text-[10px] text-slate-500 font-mono">{item.action}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Decision Modal (Approve / Reject / Modify) */}
      {isDecisionModalOpen && selectedApproval && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl animate-scaleUp space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {decisionType === 'APPROVE' ? 'Approve Deliverable' : 'Request Deliverable Revisions'}
            </h3>
            <p className="text-xs text-slate-500">{selectedApproval.title}</p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {decisionType === 'APPROVE' ? 'CEO Approval Commentary' : 'Revision Feedback Notes'}
              </label>
              <textarea
                rows={3}
                placeholder={
                  decisionType === 'APPROVE'
                    ? 'e.g. Approved for production deployment.'
                    : 'Detail the exact deficiencies or corrections needed...'
                }
                value={decisionComment}
                onChange={(e) => setDecisionComment(e.target.value)}
                className="w-full p-3 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent font-sans"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsDecisionModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyDecision}
                disabled={Boolean(approvalActionLoading)}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition shadow-sm ${
                  decisionType === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {approvalActionLoading ? 'Applying...' : `Confirm ${decisionType}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Confirmation Modal */}
      {isPauseConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl animate-scaleUp space-y-4">
            <div className="flex items-center gap-3 text-amber-600">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-base font-bold text-slate-900">
                {isPaused ? 'Resume Company Operations?' : 'Pause Company Operations?'}
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isPaused
                ? 'Resuming company operations will restore all paused agents back to active IDLE status and restart autonomous task workflows.'
                : 'Pausing will immediately halt all autonomous AI employees and pause active task executions across the company.'}
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason / Audit Log Note (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Scheduled architecture review"
                value={pauseReason}
                onChange={(e) => setPauseReason(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsPauseConfirmOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTogglePause}
                disabled={pauseLoading}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition shadow-sm ${
                  isPaused
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {pauseLoading ? 'Processing...' : isPaused ? 'Resume Company' : 'Pause Company'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
