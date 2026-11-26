import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  primaryAction?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
  compact?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={`bg-white border border-slate-200/90 rounded-2xl text-center flex flex-col items-center justify-center shadow-card ${
        compact ? 'py-10 px-6' : 'py-16 px-6'
      } ${className}`}
    >
      {/* Subtle geometric dual-ring icon illustration */}
      <div className="relative mb-4 flex items-center justify-center">
        <div className="w-16 h-16 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-center justify-center rotate-3">
          <div className="w-12 h-12 rounded-xl bg-white border border-slate-200/90 shadow-xs flex items-center justify-center text-indigo-600 -rotate-3">
            {icon}
          </div>
        </div>
      </div>

      <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight max-w-md">
        {title}
      </h3>
      <p className="text-xs text-slate-500 mt-1.5 max-w-sm leading-relaxed">
        {description}
      </p>

      {(primaryAction || secondaryAction) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {secondaryAction && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={secondaryAction.icon}
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </Button>
          )}
          {primaryAction && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={primaryAction.icon}
              onClick={primaryAction.onClick}
            >
              {primaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
