import React, { useState } from 'react';
import { Bot } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '../ui';
import { AgentSummary } from '../../types/agent';

interface WorkforceDistributionChartProps {
  agents: AgentSummary[];
  onActionClick?: () => void;
}

export const WorkforceDistributionChart: React.FC<WorkforceDistributionChartProps> = ({
  agents,
  onActionClick,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const total = agents.length;
  const activeCount = agents.filter((a) =>
    ['ACTIVE', 'REASONING', 'EXECUTING_TOOL'].includes(a.status)
  ).length;
  const idleCount = agents.filter((a) => ['IDLE', 'CREATED'].includes(a.status)).length;
  const waitingCount = agents.filter((a) =>
    ['PAUSED', 'AWAITING_APPROVAL', 'QUEUED'].includes(a.status)
  ).length;
  const blockedCount = agents.filter((a) =>
    ['FAILED', 'TERMINATED', 'BLOCKED'].includes(a.status)
  ).length;

  const segments = [
    { key: 'active', label: 'Active / Working', value: activeCount, color: '#10b981', dot: 'bg-emerald-500' },
    { key: 'idle', label: 'Idle / Ready', value: idleCount, color: '#94a3b8', dot: 'bg-slate-400' },
    { key: 'waiting', label: 'Paused / Waiting', value: waitingCount, color: '#f59e0b', dot: 'bg-amber-500' },
    { key: 'blocked', label: 'Blocked / Offline', value: blockedCount, color: '#f43f5e', dot: 'bg-rose-500' },
  ];

  // SVG Ring calculation
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  return (
    <Card className="h-full flex flex-col">
      <CardHeader
        title="Workforce Status Distribution"
        subtitle="Live breakdown across staffed AI employees"
        icon={<Bot className="w-4 h-4 text-indigo-600" />}
      />

      {total === 0 ? (
        <div className="mt-5 flex-1 flex items-center justify-center">
          <EmptyState
            compact
            icon={<Bot className="w-6 h-6" />}
            title="No AI employees provisioned"
            description="Staff your organizational hierarchy to observe real-time workforce status distribution."
            primaryAction={
              onActionClick
                ? { label: 'View AI Employees', onClick: onActionClick }
                : undefined
            }
            className="w-full border-dashed bg-slate-50/50 shadow-none"
          />
        </div>
      ) : (
        <div className="mt-6 flex flex-col sm:flex-row items-center gap-6 flex-1">
          {/* Donut Chart */}
          <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="16"
              />
              {segments.map((seg) => {
                if (seg.value === 0) return null;
                const ratio = seg.value / total;
                const dashLength = ratio * circumference;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += dashLength;
                const isHovered = hoveredKey === seg.key;

                return (
                  <circle
                    key={seg.key}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? '20' : '16'}
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300 cursor-pointer"
                    onMouseEnter={() => setHoveredKey(seg.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {hoveredKey
                  ? segments.find((s) => s.key === hoveredKey)?.value ?? total
                  : total}
              </span>
              <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                {hoveredKey
                  ? segments.find((s) => s.key === hoveredKey)?.label.split('/')[0]
                  : 'Total Staff'}
              </span>
            </div>
          </div>

          {/* Interactive Legend */}
          <div className="flex-1 w-full space-y-2.5">
            {segments.map((seg) => {
              const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
              return (
                <div
                  key={seg.key}
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border transition-colors cursor-default ${
                    hoveredKey === seg.key
                      ? 'bg-slate-50 border-slate-300'
                      : 'bg-white border-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${seg.dot}`} />
                    <span className="text-xs font-medium text-slate-700">{seg.label}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="font-bold text-slate-900">{seg.value}</span>
                    <span className="text-[11px] text-slate-400 w-8 text-right">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
};
