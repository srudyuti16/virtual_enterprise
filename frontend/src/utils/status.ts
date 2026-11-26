export type SemanticTone = 'success' | 'neutral' | 'warning' | 'danger' | 'indigo' | 'blue';

export interface StatusMeta {
  label: string;
  tone: SemanticTone;
  dotColor: string;
  pillClasses: string;
  pulse?: boolean;
}

/**
 * Standardized status indicator semantics:
 * - Green: active, working, completed, approved
 * - Gray: idle, standby, backlog, created
 * - Amber: waiting, queued, paused, pending dependencies, under review
 * - Red: blocked, failed, terminated, critical
 */
export function getAgentStatusMeta(status: string): StatusMeta {
  switch (status?.toUpperCase()) {
    case 'ACTIVE':
    case 'REASONING':
    case 'EXECUTING_TOOL':
      return {
        label:
          status === 'REASONING'
            ? 'Reasoning'
            : status === 'EXECUTING_TOOL'
            ? 'Working'
            : 'Active',
        tone: 'success',
        dotColor: 'bg-emerald-500',
        pillClasses: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        pulse: true,
      };
    case 'IDLE':
    case 'CREATED':
      return {
        label: status === 'CREATED' ? 'Provisioned' : 'Idle',
        tone: 'neutral',
        dotColor: 'bg-slate-400',
        pillClasses: 'bg-slate-100 text-slate-700 border-slate-200',
        pulse: false,
      };
    case 'AWAITING_APPROVAL':
    case 'QUEUED':
    case 'PAUSED':
      return {
        label:
          status === 'AWAITING_APPROVAL'
            ? 'Awaiting Approval'
            : status === 'QUEUED'
            ? 'Queued'
            : 'Paused',
        tone: 'warning',
        dotColor: 'bg-amber-500',
        pillClasses: 'bg-amber-50 text-amber-700 border-amber-200/80',
        pulse: status === 'AWAITING_APPROVAL',
      };
    case 'FAILED':
    case 'TERMINATED':
    case 'BLOCKED':
      return {
        label:
          status === 'FAILED'
            ? 'Error'
            : status === 'TERMINATED'
            ? 'Terminated'
            : 'Blocked',
        tone: 'danger',
        dotColor: 'bg-rose-500',
        pillClasses: 'bg-rose-50 text-rose-700 border-rose-200/80',
        pulse: false,
      };
    default:
      return {
        label: status || 'Unknown',
        tone: 'neutral',
        dotColor: 'bg-slate-400',
        pillClasses: 'bg-slate-100 text-slate-600 border-slate-200',
      };
  }
}

export function getTaskStatusMeta(status: string): StatusMeta {
  switch (status?.toUpperCase()) {
    case 'COMPLETED':
      return {
        label: 'Completed',
        tone: 'success',
        dotColor: 'bg-emerald-500',
        pillClasses: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      };
    case 'READY':
    case 'IN_PROGRESS':
    case 'ASSIGNED':
      return {
        label:
          status === 'IN_PROGRESS'
            ? 'In Progress'
            : status === 'READY'
            ? 'Ready'
            : 'Assigned',
        tone: 'indigo',
        dotColor: status === 'IN_PROGRESS' ? 'bg-indigo-500' : 'bg-emerald-500',
        pillClasses:
          status === 'IN_PROGRESS'
            ? 'bg-indigo-50 text-indigo-700 border-indigo-200/80'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        pulse: status === 'IN_PROGRESS',
      };
    case 'PENDING_DEPENDENCIES':
    case 'UNDER_REVIEW':
      return {
        label: status === 'UNDER_REVIEW' ? 'Under Review' : 'Waiting Deps',
        tone: 'warning',
        dotColor: 'bg-amber-500',
        pillClasses: 'bg-amber-50 text-amber-700 border-amber-200/80',
      };
    case 'BLOCKED':
    case 'FAILED':
    case 'CANCELLED':
      return {
        label: status === 'BLOCKED' ? 'Blocked' : status === 'FAILED' ? 'Failed' : 'Cancelled',
        tone: 'danger',
        dotColor: 'bg-rose-500',
        pillClasses: 'bg-rose-50 text-rose-700 border-rose-200/80',
      };
    case 'BACKLOG':
    default:
      return {
        label: 'Backlog',
        tone: 'neutral',
        dotColor: 'bg-slate-400',
        pillClasses: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export function getPriorityClasses(priority: string): string {
  switch (priority?.toUpperCase()) {
    case 'CRITICAL':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'HIGH':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'MEDIUM':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function getDepartmentAccent(code?: string): { bg: string; text: string; border: string; bar: string } {
  const hash = (code || 'GEN')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palette = [
    { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', bar: 'bg-indigo-500' },
    { bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200', bar: 'bg-violet-500' },
    { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', bar: 'bg-blue-500' },
    { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', bar: 'bg-emerald-500' },
    { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', bar: 'bg-amber-500' },
    { bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200', bar: 'bg-cyan-500' },
  ];
  return palette[hash % palette.length];
}
