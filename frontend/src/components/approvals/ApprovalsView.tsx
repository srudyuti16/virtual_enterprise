import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  RefreshCw,
  ArrowUpRight,
} from 'lucide-react';
import { commandCenterApi } from '../../api/commandCenterApi';
import { taskApi } from '../../api/taskApi';
import { PendingApprovalItem } from '../../types/commandCenter';
import { TaskSummary } from '../../types/task';
import {
  Badge,
  Button,
  Card,
  CardSkeleton,
  EmptyState,
  Tabs,
} from '../ui';
import { toast } from '../../stores/useToastStore';

interface ApprovalsViewProps {
  enterpriseId: string;
  onInspectTask?: (taskId: string) => void;
  onApprovalsUpdated?: () => void;
}

export const ApprovalsView: React.FC<ApprovalsViewProps> = ({
  enterpriseId,
  onInspectTask,
  onApprovalsUpdated,
}) => {
  const [approvals, setApprovals] = useState<PendingApprovalItem[]>([]);
  const [reviewTasks, setReviewTasks] = useState<TaskSummary[]>([]);
  const [selectedItem, setSelectedItem] = useState<PendingApprovalItem | null>(null);
  const [activeTab, setActiveTab] = useState<'GOVERNANCE' | 'DELIVERABLES'>('GOVERNANCE');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [apprs, tasks] = await Promise.all([
        commandCenterApi.getApprovals(enterpriseId),
        taskApi.listTasks(enterpriseId, { status: 'UNDER_REVIEW' }),
      ]);
      setApprovals(apprs);
      setReviewTasks(tasks);
      if (apprs.length > 0 && (!selectedItem || !apprs.some((a) => a.id === selectedItem.id))) {
        setSelectedItem(apprs[0]);
      } else if (apprs.length === 0) {
        setSelectedItem(null);
      }
    } catch (err) {
      console.error('Failed to load approvals inbox:', err);
      toast.error('Failed to load approvals');
    } finally {
      setLoading(false);
    }
  }, [enterpriseId, selectedItem]);

  useEffect(() => {
    loadData();
  }, [enterpriseId]);

  const handleDecision = async (decision: 'APPROVE' | 'REJECT') => {
    if (!selectedItem) return;
    setSubmitting(true);
    try {
      await commandCenterApi.decideApproval(enterpriseId, selectedItem.id, {
        decision,
        comment: comment.trim() || undefined,
      });
      toast.success(
        decision === 'APPROVE' ? 'Approval granted' : 'Approval rejected',
        selectedItem.title
      );
      setComment('');
      await loadData();
      onApprovalsUpdated?.();
    } catch (err) {
      toast.error('Failed to submit approval decision');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Executive Approvals Inbox
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Review sensitive operational requests, autonomous escalations, and task deliverable sign-offs.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Tabs
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: 'GOVERNANCE', label: 'Approval Requests', badge: approvals.length },
              { id: 'DELIVERABLES', label: 'Tasks Under Review', badge: reviewTasks.length },
            ]}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <CardSkeleton />
          <div className="lg:col-span-2">
            <CardSkeleton />
          </div>
        </div>
      ) : activeTab === 'GOVERNANCE' ? (
        approvals.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="w-6 h-6" />}
            title="All governance approvals resolved"
            description="Your enterprise has zero pending approvals. Sensitive operations, budget exceptions, and escalations will appear here for CEO review."
            secondaryAction={
              reviewTasks.length > 0
                ? {
                    label: `Inspect ${reviewTasks.length} Task(s) Under Review`,
                    onClick: () => setActiveTab('DELIVERABLES'),
                  }
                : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Queue List */}
            <Card padding="none" className="overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Pending Queue ({approvals.length})
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
                {approvals.map((item) => {
                  const isSelected = selectedItem?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className={`w-full text-left p-4 transition-colors ${
                        isSelected
                          ? 'bg-indigo-50/70 border-l-2 border-l-indigo-600'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <Badge tone="indigo">{item.approval_type}</Badge>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {new Date(item.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold text-slate-900 line-clamp-1">
                        {item.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                        {item.description}
                      </p>
                      <div className="text-[10px] text-slate-400 mt-2">
                        Requested by <strong className="text-slate-600">{item.requested_by}</strong>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Detail Inspector */}
            {selectedItem && (
              <Card padding="lg" className="lg:col-span-2 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <Badge tone="warning" dot>
                        {selectedItem.approval_type}
                      </Badge>
                      <Badge tone="neutral">Priority: {selectedItem.priority}</Badge>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">{selectedItem.title}</h2>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                      <span>Requested by {selectedItem.requested_by}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(selectedItem.created_at).toLocaleString()}
                      </span>
                    </p>
                  </div>

                  {selectedItem.task_id && onInspectTask && (
                    <Button
                      variant="outline"
                      size="xs"
                      rightIcon={<ArrowUpRight className="w-3.5 h-3.5" />}
                      onClick={() => onInspectTask(selectedItem.task_id!)}
                    >
                      Inspect Linked Task
                    </Button>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">Context & Rationale</h4>
                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                    {selectedItem.description}
                  </p>
                </div>

                {selectedItem.proposed_payload &&
                  Object.keys(selectedItem.proposed_payload).length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-700">Proposed Payload</h4>
                      <pre className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-[11px] font-mono text-slate-700 overflow-x-auto">
                        {JSON.stringify(selectedItem.proposed_payload, null, 2)}
                      </pre>
                    </div>
                  )}

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="block text-xs font-semibold text-slate-700">
                    Executive Commentary / Audit Note
                  </label>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Add decision notes, feedback, or compliance guidance..."
                    className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5">
                  <Button
                    variant="outline"
                    size="md"
                    disabled={submitting}
                    leftIcon={<XCircle className="w-4 h-4 text-rose-600" />}
                    onClick={() => handleDecision('REJECT')}
                  >
                    Reject Request
                  </Button>
                  <Button
                    variant="success"
                    size="md"
                    loading={submitting}
                    leftIcon={<CheckCircle2 className="w-4 h-4" />}
                    onClick={() => handleDecision('APPROVE')}
                  >
                    Approve & Authorize
                  </Button>
                </div>
              </Card>
            )}
          </div>
        )
      ) : reviewTasks.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-6 h-6" />}
          title="No task deliverables awaiting review"
          description="When AI employees complete work on tasks marked for CEO review, deliverables will surface here for inspection."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reviewTasks.map((task) => (
            <Card
              key={task.id}
              hoverable
              onClick={() => onInspectTask?.(task.id)}
              className="flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <Badge tone="warning" dot>
                    Under Review
                  </Badge>
                  <span className="text-[11px] font-mono text-slate-500">
                    {task.department_code}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 line-clamp-2">{task.title}</h4>
                {task.project_name && (
                  <p className="text-xs text-slate-500 mt-1">Project: {task.project_name}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 truncate">
                  {task.assigned_agent_name || 'Assigned Agent'}
                </span>
                <span className="text-indigo-600 font-semibold flex items-center gap-1 shrink-0">
                  Review <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
