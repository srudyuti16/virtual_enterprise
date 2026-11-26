import React from 'react';
import { Building } from 'lucide-react';
import { Card, CardHeader, EmptyState, ProgressBar } from '../ui';
import { DepartmentPerformanceMetric } from '../../types/commandCenter';
import { getDepartmentAccent } from '../../utils/status';

interface DepartmentBarChartProps {
  departments: DepartmentPerformanceMetric[];
  onNavigateOrg?: () => void;
}

export const DepartmentBarChart: React.FC<DepartmentBarChartProps> = ({
  departments,
  onNavigateOrg,
}) => {
  return (
    <Card>
      <CardHeader
        title="Department Overview & Delivery"
        subtitle="Headcount and task completion efficiency by organizational unit"
        icon={<Building className="w-4 h-4 text-indigo-600" />}
        action={
          departments.length > 0 ? (
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full tabular-nums">
              {departments.length} departments
            </span>
          ) : undefined
        }
      />

      {departments.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            compact
            icon={<Building className="w-6 h-6" />}
            title="No departments initialized"
            description="Synthesize and approve your organization structure to track departmental throughput."
            primaryAction={
              onNavigateOrg ? { label: 'Configure Organization', onClick: onNavigateOrg } : undefined
            }
            className="border-dashed bg-slate-50/50 shadow-none"
          />
        </div>
      ) : (
        <div className="mt-5 space-y-3.5">
          {departments.map((dept) => {
            const accent = getDepartmentAccent(dept.code);
            return (
              <div
                key={dept.id}
                className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${accent.bg} ${accent.text} ${accent.border}`}
                    >
                      {dept.code}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {dept.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-[11px] text-slate-500 tabular-nums">
                    <span>
                      <strong className="text-slate-800">{dept.agents_count}</strong> agents
                    </span>
                    <span>
                      <strong className="text-emerald-700">{dept.tasks_completed}</strong>/{dept.tasks_total} tasks
                    </span>
                    {dept.tasks_blocked > 0 && (
                      <span className="text-rose-600 font-semibold">
                        {dept.tasks_blocked} blocked
                      </span>
                    )}
                    <span className="font-mono font-bold text-slate-900 w-10 text-right">
                      {dept.completion_rate}%
                    </span>
                  </div>
                </div>

                <ProgressBar
                  value={dept.completion_rate}
                  tone={dept.tasks_blocked > 0 ? 'amber' : 'indigo'}
                  size="sm"
                />
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
