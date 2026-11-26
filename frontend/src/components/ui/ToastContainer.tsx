import React from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { ToastItem, useToastStore } from '../../stores/useToastStore';

const iconMap = {
  success: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />,
  error: <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />,
  warning: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />,
  info: <Info className="w-4 h-4 text-indigo-600 shrink-0" />,
};

const borderMap = {
  success: 'border-emerald-200/90',
  error: 'border-rose-200/90',
  warning: 'border-amber-200/90',
  info: 'border-indigo-200/90',
};

const ToastCard: React.FC<{ item: ToastItem; onDismiss: (id: string) => void }> = ({
  item,
  onDismiss,
}) => (
  <div
    className={`w-80 bg-white border ${borderMap[item.variant]} rounded-xl shadow-popover p-3.5 flex items-start gap-3 animate-slideInUp`}
    role="status"
  >
    <div className="mt-0.5">{iconMap[item.variant]}</div>
    <div className="flex-1 min-w-0">
      <p className="text-xs font-semibold text-slate-900 leading-snug">{item.title}</p>
      {item.description && (
        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{item.description}</p>
      )}
    </div>
    <button
      type="button"
      onClick={() => onDismiss(item.id)}
      className="p-0.5 text-slate-400 hover:text-slate-700 rounded transition-colors shrink-0"
      aria-label="Dismiss notification"
    >
      <X className="w-3.5 h-3.5" />
    </button>
  </div>
);

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 pointer-events-auto">
      {toasts.map((t) => (
        <ToastCard key={t.id} item={t} onDismiss={dismissToast} />
      ))}
    </div>
  );
};
