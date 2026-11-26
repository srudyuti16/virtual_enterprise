import React from 'react';

interface ProgressBarProps {
  value: number;
  tone?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'slate';
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
  label?: string;
  className?: string;
}

const barColors = {
  indigo: 'bg-indigo-600',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-600',
};

const heightClasses = {
  xs: 'h-1',
  sm: 'h-1.5',
  md: 'h-2',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  tone = 'indigo',
  size = 'sm',
  showLabel = false,
  label,
  className = '',
}) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

  return (
    <div className={`w-full ${className}`}>
      {(showLabel || label) && (
        <div className="flex items-center justify-between text-[11px] mb-1.5">
          <span className="text-slate-500 font-medium">{label || 'Progress'}</span>
          <span className="font-semibold text-slate-900 tabular-nums font-mono">
            {Math.round(clamped)}%
          </span>
        </div>
      )}
      <div className={`w-full ${heightClasses[size]} rounded-full bg-slate-100 overflow-hidden`}>
        <div
          className={`h-full ${barColors[tone]} rounded-full transition-all duration-500 ease-out`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};
