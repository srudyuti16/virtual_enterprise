import React from 'react';
import { SemanticTone } from '../../utils/status';

interface BadgeProps {
  tone?: SemanticTone;
  dot?: boolean;
  pulse?: boolean;
  size?: 'xs' | 'sm';
  className?: string;
  children: React.ReactNode;
}

const toneClasses: Record<SemanticTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200/90',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/90',
  blue: 'bg-blue-50 text-blue-700 border-blue-200/90',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200/90',
  warning: 'bg-amber-50 text-amber-700 border-amber-200/90',
  danger: 'bg-rose-50 text-rose-700 border-rose-200/90',
};

const dotClasses: Record<SemanticTone, string> = {
  neutral: 'bg-slate-400',
  indigo: 'bg-indigo-500',
  blue: 'bg-blue-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
};

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  dot = false,
  pulse = false,
  size = 'xs',
  className = '',
  children,
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${
        size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${toneClasses[tone]} ${className}`}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          {pulse && (
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dotClasses[tone]}`}
            />
          )}
          <span
            className={`relative inline-flex rounded-full h-1.5 w-1.5 ${dotClasses[tone]}`}
          />
        </span>
      )}
      {children}
    </span>
  );
};
