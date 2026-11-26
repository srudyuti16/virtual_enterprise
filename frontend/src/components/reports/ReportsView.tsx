import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  Download,
  RefreshCw,
  FileSpreadsheet,
  FileJson,
  Activity,
  Coins,
  CheckCircle2,
  Bot,
} from 'lucide-react';
import { commandCenterApi } from '../../api/commandCenterApi';
import { taskApi } from '../../api/taskApi';
import { agentApi } from '../../api/agentApi';
import { ExecutiveOverviewResponse } from '../../types/commandCenter';
import { Project, TaskSummary } from '../../types/task';
import { AgentSummary } from '../../types/agent';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSkeleton,
  EmptyState,
  ProgressBar,
} from '../ui';
import { DepartmentBarChart } from '../charts/DepartmentBarChart';
import { toast } from '../../stores/useToastStore';

interface ReportsViewProps {
  enterpriseId: string;
  enterpriseName: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  enterpriseId,
  enterpriseName,
}) => {
  const [overview, setOverview] = useState<ExecutiveOverviewResponse | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<TaskSummary[]>([]);
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, projs, tsks, ags] = await Promise.all([
        commandCenterApi.getOverview(enterpriseId),
        taskApi.listProjects(enterpriseId),
        taskApi.listTasks(enterpriseId),
        agentApi.listAgents(enterpriseId),
      ]);
      setOverview(ov);
      setProjects(projs);
      setTasks(tsks);
      setAgents(ags);
    } catch (err) {
      console.error('Failed to compile enterprise reports:', err);
      toast.error('Failed to load report metrics');
    } finally {
      setLoading(false);
    }
  }, [enterpriseId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExportJson = () => {
    if (!overview) return;
    const payload = {
      generated_at: new Date().toISOString(),
      enterprise_id: enterpriseId,
      enterprise_name: enterpriseName,
      business_health: overview.business_health,
      workforce_statistics: overview.workforce_statistics,
      department_performance: overview.department_performance,
      projects,
      tasks_summary_count: tasks.length,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${enterpriseName.toLowerCase().replace(/\s+/g, '-')}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('JSON report exported');
  };

  const handleExportCsv = () => {
    if (!overview) return;
    const headers = ['Department Code', 'Department Name', 'Agents', 'Total Tasks', 'Completed Tasks', 'Blocked Tasks', 'Completion Rate %'];
    const rows = overview.department_performance.map((d) => [
      d.code,
      `"${d.name.replace(/"/g, '""')}"`,
      d.agents_count,
      d.tasks_total,
      d.tasks_completed,
      d.tasks_blocked,
      d.completion_rate,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${enterpriseName.toLowerCase().replace(/\s+/g, '-')}-departments.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV report exported');
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fadeIn">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <CardSkeleton />
      </div>
    );
  }

  if (!overview) {
    return (
      <EmptyState
        icon={<BarChart3 className="w-6 h-6" />}
        title="Unable to compile enterprise reports"
        description="Real-time enterprise telemetry could not be retrieved right now."
        primaryAction={{
          label: 'Retry Report Compilation',
          onClick: loadReports,
        }}
      />
    );
  }

  const health = overview.business_health;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Enterprise Analytics & Audit Reports
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verified execution metrics, budget allocation, and departmental scorecards grounded directly in live data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<FileJson className="w-3.5 h-3.5 text-indigo-600" />}
            onClick={handleExportJson}
          >
            Export JSON
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={loadReports}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Authentic Health & Capital Scorecard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Enterprise Health Score</span>
            <Activity className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {health.overall_score}
            </span>
            <span className="text-xs text-slate-400">/ 100</span>
          </div>
          <div className="mt-2">
            <Badge
              tone={
                health.health_status === 'EXCELLENT' || health.health_status === 'HEALTHY'
                  ? 'success'
                  : 'warning'
              }
            >
              {health.health_status}
            </Badge>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Budget Utilization</span>
            <Coins className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            ${health.budget_spent.toLocaleString()}
          </div>
          <div className="mt-2">
            <ProgressBar
              value={health.budget_utilization_rate}
              label={`of $${health.budget_allocated.toLocaleString()} cap`}
              showLabel
              tone="indigo"
            />
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Task Completion Rate</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {health.task_completion_rate}%
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {health.tasks_completed} completed out of {health.tasks_total} total
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Workforce Capacity</span>
            <Bot className="w-4 h-4 text-violet-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {agents.length}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {overview.workforce_statistics.active_agents} active •{' '}
            {overview.workforce_statistics.paused_agents} paused
          </div>
        </Card>
      </div>

      {/* Department Delivery Visual Comparison */}
      <DepartmentBarChart departments={overview.department_performance} />

      {/* Projects Audit Table */}
      <Card>
        <CardHeader
          title="Projects Delivery & Budget Ledger"
          subtitle="Real-time accounting of project progress and allocated capital"
          icon={<Download className="w-4 h-4 text-indigo-600" />}
        />

        {projects.length === 0 ? (
          <div className="mt-4 p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            No projects created in this workspace yet.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-3 rounded-tl-lg">Project</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Tasks</th>
                  <th className="py-2.5 px-3">Progress</th>
                  <th className="py-2.5 px-3">Budget Allocated</th>
                  <th className="py-2.5 px-3 rounded-tr-lg">Budget Spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-3 font-semibold text-slate-900">{p.name}</td>
                    <td className="py-3 px-3">
                      <Badge tone={p.status === 'COMPLETED' ? 'success' : 'indigo'}>
                        {p.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                      {p.completed_tasks}/{p.total_tasks}
                    </td>
                    <td className="py-3 px-3 w-40">
                      <ProgressBar value={p.progress_percentage} size="xs" showLabel />
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                      ${p.budget_allocated.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums font-semibold text-slate-900">
                      ${p.budget_spent.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
