import React, { useState } from 'react';
import { CheckSquare } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '../ui';
import { TaskSummary } from '../../types/task';

interface TaskPipelineChartProps {
  tasks: TaskSummary[];
  onCreateTask?: () => void;
}

export const TaskPipelineChart: React.FC<TaskPipelineChartProps> = ({
  tasks,
  onCreateTask,
}) => {
  const [hoveredStage, setHoveredStage] = useState<string | null>(null);

  const total = tasks.length;
  const stages = [
    {
      key: 'COMPLETED',
      label: 'Completed',
      count: tasks.filter((t) => t.status === 'COMPLETED').length,
      barColor: '#10b981',
      bgPill: 'bg-emerald-50 text-emerald-700',
    },
    {
      key: 'IN_PROGRESS',
      label: 'In Progress',
      count: tasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'ASSIGNED').length,
      barColor: '#4f46e5',
      bgPill: 'bg-indigo-50 text-indigo-700',
    },
    {
      key: 'UNDER_REVIEW',
      label: 'Review',
      count: tasks.filter((t) => t.status === 'UNDER_REVIEW').length,
      barColor: '#8b5cf6',
      bgPill: 'bg-violet-50 text-violet-700',
    },
    {
      key: 'READY',
      label: 'Ready',
      count: tasks.filter((t) => t.status === 'READY' || t.status === 'BACKLOG').length,
      barColor: '#64748b',
      bgPill: 'bg-slate-100 text-slate-700',
    },
    {
      key: 'WAITING',
      label: 'Waiting Deps',
      count: tasks.filter((t) => t.status === 'PENDING_DEPENDENCIES').length,
      barColor: '#f59e0b',
      bgPill: 'bg-amber-50 text-amber-700',
    },
    {
      key: 'BLOCKED',
      label: 'Blocked',
      count: tasks.filter((t) => t.status === 'BLOCKED' || t.status === 'FAILED').length,
      barColor: '#f43f5e',
      bgPill: 'bg-rose-50 text-rose-700',
    },
  ];

  const maxCount = Math.max(1, ...stages.map((s) => s.count));

  return (
    <Card className="h-full flex flex-col">
      <CardHeader
        title="Task Execution Pipeline"
        subtitle="Authentic task throughput across workflow states"
        icon={<CheckSquare className="w-4 h-4 text-indigo-600" />}
        action={
          total > 0 ? (
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full tabular-nums">
              {total} total
            </span>
          ) : undefined
        }
      />

      {total === 0 ? (
        <div className="mt-5 flex-1 flex items-center justify-center">
          <EmptyState
            compact
            icon={<CheckSquare className="w-6 h-6" />}
            title="No tasks in pipeline yet"
            description="Create a strategic task or issue an AI command to monitor workflow throughput here."
            primaryAction={
              onCreateTask ? { label: 'Create First Task', onClick: onCreateTask } : undefined
            }
            className="w-full border-dashed bg-slate-50/50 shadow-none"
          />
        </div>
      ) : (
        <div className="mt-5 flex-1 flex flex-col justify-between space-y-5">
          {/* Proportional Stacked Pill Bar */}
          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex gap-0.5">
              {stages.map((stage) => {
                if (stage.count === 0) return null;
                const widthPct = (stage.count / total) * 100;
                return (
                  <div
                    key={stage.key}
                    style={{ width: `${widthPct}%`, backgroundColor: stage.barColor }}
                    className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
                    title={`${stage.label}: ${stage.count}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Vertical Bar Chart */}
          <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-36 pt-4 border-b border-slate-100 pb-2">
            {stages.map((stage) => {
              const heightPct = stage.count === 0 ? 4 : Math.max(12, Math.round((stage.count / maxCount) * 100));
              const isHovered = hoveredStage === stage.key;
              return (
                <div
                  key={stage.key}
                  onMouseEnter={() => setHoveredStage(stage.key)}
                  onMouseLeave={() => setHoveredStage(null)}
                  className="flex flex-col items-center justify-end h-full group cursor-default"
                >
                  <span
                    className={`text-[11px] font-bold tabular-nums mb-1 transition-colors ${
                      isHovered ? 'text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    {stage.count}
                  </span>
                  <div className="w-full max-w-[36px] flex-1 flex items-end justify-center">
                    <div
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: stage.count === 0 ? '#e2e8f0' : stage.barColor,
                      }}
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        isHovered ? 'opacity-90 scale-x-105' : 'opacity-100'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Axis Labels */}
          <div className="grid grid-cols-6 gap-2 sm:gap-3 text-center">
            {stages.map((stage) => (
              <span
                key={stage.key}
                className="text-[10px] font-medium text-slate-500 truncate"
                title={stage.label}
              >
                {stage.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
};
