import React, { useState, useEffect } from 'react';
import { TaskDetail, TaskPriority, TaskStatus, TaskSummary } from '../../types/task';
import { AgentSummary } from '../../types/agent';
import { taskApi } from '../../api/taskApi';
import { orchestrationApi } from '../../api/orchestrationApi';
import { communicationApi } from '../../api/communicationApi';
import { WorkflowStatusResponse } from '../../types/orchestration';
import { AgentMessage } from '../../types/communication';
import {
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
  Plus,
  Trash2,
  History,
  RotateCcw,
  Check,
  Bot,
  Sparkles,
  Cpu,
  Terminal,
  MessageSquare,
  Send,
} from 'lucide-react';

interface TaskDetailModalProps {
  enterpriseId: string;
  taskId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onTaskUpdated: () => void;
  availableTasks: TaskSummary[];
  agents?: AgentSummary[];
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  enterpriseId,
  taskId,
  isOpen,
  onClose,
  onTaskUpdated,
  availableTasks,
}) => {
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Deliverable Submission State
  const [isSubmittingDeliverable, setIsSubmittingDeliverable] = useState(false);
  const [deliverableKey, setDeliverableKey] = useState('');
  const [deliverableValue, setDeliverableValue] = useState('');
  const [deliverablesObj, setDeliverablesObj] = useState<Record<string, any>>({});
  const [reviewNotes, setReviewNotes] = useState('');

  // Add Dependency State
  const [isAddingDep, setIsAddingDep] = useState(false);
  const [selectedDepId, setSelectedDepId] = useState('');

  // Action Loading
  const [actionLoading, setActionLoading] = useState(false);
  const [wfStatus, setWfStatus] = useState<WorkflowStatusResponse | null>(null);
  const [isOrchestrating, setIsOrchestrating] = useState(false);

  // Task Thread Communication
  const [taskMessages, setTaskMessages] = useState<AgentMessage[]>([]);
  const [newMsgText, setNewMsgText] = useState('');
  const [isSendingMsg, setIsSendingMsg] = useState(false);

  useEffect(() => {
    if (isOpen && taskId) {
      loadTaskDetail();
      loadWorkflowStatus();
      loadTaskMessages();
    } else {
      setTask(null);
      setWfStatus(null);
      setTaskMessages([]);
      setError(null);
      setIsSubmittingDeliverable(false);
      setIsAddingDep(false);
    }
  }, [isOpen, taskId]);

  const loadTaskMessages = async () => {
    if (!taskId) return;
    try {
      const msgs = await communicationApi.listChannelMessages(enterpriseId, {
        scope: 'TASK_THREAD',
        taskId,
      });
      setTaskMessages(msgs);
    } catch {
      // Ignore if comms not initialized
    }
  };

  const handleSendTaskMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newMsgText.trim() || !taskId || isSendingMsg) return;
    setIsSendingMsg(true);
    try {
      const msg = await communicationApi.sendMessage(enterpriseId, {
        scope: 'TASK_THREAD',
        task_id: taskId,
        content: newMsgText.trim(),
      });
      setTaskMessages((prev) => [...prev, msg]);
      setNewMsgText('');
    } catch (err) {
      console.error('Failed to send task message:', err);
    } finally {
      setIsSendingMsg(false);
    }
  };

  const loadWorkflowStatus = async () => {
    if (!taskId) return;
    try {
      const data = await orchestrationApi.getOrchestrationStatus(enterpriseId, taskId);
      setWfStatus(data);
    } catch {
      // Ignored if no workflow exists yet
    }
  };

  const loadTaskDetail = async () => {
    if (!taskId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await taskApi.getTask(enterpriseId, taskId);
      setTask(data);
      setDeliverablesObj(data.deliverables || data.output_artifacts || {});
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load task details.');
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteOrchestration = async () => {
    if (!taskId) return;
    try {
      setIsOrchestrating(true);
      setError(null);
      await orchestrationApi.executeOrchestration(enterpriseId, taskId, {
        max_iterations: 3,
        timeout_seconds: 90,
      });
      await Promise.all([loadTaskDetail(), loadWorkflowStatus()]);
      onTaskUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Multi-agent orchestration workflow failed.');
    } finally {
      setIsOrchestrating(false);
    }
  };

  const handleResumeWorkflow = async (action: 'approve' | 'request_changes') => {
    if (!taskId) return;
    try {
      setActionLoading(true);
      setError(null);
      await orchestrationApi.resumeOrchestration(enterpriseId, taskId, {
        action,
        feedback_notes: reviewNotes || (action === 'approve' ? 'Approved by CEO' : 'Revisions requested by CEO'),
      });
      setReviewNotes('');
      await Promise.all([loadTaskDetail(), loadWorkflowStatus()]);
      onTaskUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to resume workflow.');
    } finally {
      setActionLoading(false);
    }
  };

  if (!isOpen || !taskId) return null;

  const handleStartTask = async () => {
    try {
      setActionLoading(true);
      setError(null);
      const updated = await taskApi.transitionTaskStatus(enterpriseId, taskId, {
        target_status: 'IN_PROGRESS',
        note: 'Task execution started.',
      });
      setTask(updated);
      onTaskUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to start task.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitDeliverables = async () => {
    try {
      setActionLoading(true);
      setError(null);
      const updated = await taskApi.reviewTask(enterpriseId, taskId, {
        action: 'submit',
        deliverables: deliverablesObj,
        review_notes: reviewNotes || 'Work completed. Submitted for founder review.',
      });
      setTask(updated);
      setIsSubmittingDeliverable(false);
      setReviewNotes('');
      onTaskUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to submit deliverables.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveReview = async () => {
    if (wfStatus?.has_workflow && wfStatus.status === 'AWAITING_HUMAN_APPROVAL') {
      await handleResumeWorkflow('approve');
      return;
    }
    try {
      setActionLoading(true);
      setError(null);
      const updated = await taskApi.reviewTask(enterpriseId, taskId, {
        action: 'approve',
        review_notes: reviewNotes || 'Deliverables verified and approved by CEO.',
      });
      setTask(updated);
      setReviewNotes('');
      onTaskUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to approve task.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRequestChanges = async () => {
    if (!reviewNotes.trim()) {
      setError('Please provide feedback notes explaining requested revisions.');
      return;
    }
    if (wfStatus?.has_workflow && wfStatus.status === 'AWAITING_HUMAN_APPROVAL') {
      await handleResumeWorkflow('request_changes');
      return;
    }
    try {
      setActionLoading(true);
      setError(null);
      const updated = await taskApi.reviewTask(enterpriseId, taskId, {
        action: 'request_changes',
        review_notes: reviewNotes.trim(),
      });
      setTask(updated);
      setReviewNotes('');
      onTaskUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to request changes.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddDependency = async () => {
    if (!selectedDepId) return;
    try {
      setActionLoading(true);
      setError(null);
      const updated = await taskApi.addDependency(enterpriseId, taskId, selectedDepId);
      setTask(updated);
      setIsAddingDep(false);
      setSelectedDepId('');
      onTaskUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to add dependency (circular cycle detected).');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveDependency = async (depTaskId: string) => {
    try {
      setActionLoading(true);
      setError(null);
      const updated = await taskApi.removeDependency(enterpriseId, taskId, depTaskId);
      setTask(updated);
      onTaskUpdated();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to remove dependency.');
    } finally {
      setActionLoading(false);
    }
  };

  const addDeliverableField = () => {
    if (!deliverableKey.trim()) return;
    setDeliverablesObj((prev) => ({
      ...prev,
      [deliverableKey.trim()]: deliverableValue.trim(),
    }));
    setDeliverableKey('');
    setDeliverableValue('');
  };

  const getStatusBadge = (st: TaskStatus) => {
    switch (st) {
      case 'BACKLOG':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700">Backlog</span>;
      case 'PENDING_DEPENDENCIES':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30">Pending Dependencies</span>;
      case 'READY':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Ready for Execution</span>;
      case 'IN_PROGRESS':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 animate-pulse">In Progress</span>;
      case 'UNDER_REVIEW':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-500/20 text-purple-400 border border-purple-500/30">Under CEO Review</span>;
      case 'COMPLETED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Completed</span>;
      case 'FAILED':
      case 'BLOCKED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/30">Blocked / Failed</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-300">{st}</span>;
    }
  };

  const getPriorityBadge = (pr: TaskPriority) => {
    switch (pr) {
      case 'CRITICAL':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">CRITICAL</span>;
      case 'HIGH':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">HIGH</span>;
      case 'MEDIUM':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">MEDIUM</span>;
      case 'LOW':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-700 text-slate-300">LOW</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-4xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/90">
          {loading || !task ? (
            <div className="h-10 flex items-center text-sm text-slate-400">Loading task details...</div>
          ) : (
            <div className="space-y-1.5 flex-1 pr-4">
              <div className="flex items-center gap-2.5 flex-wrap">
                {getStatusBadge(task.status)}
                {getPriorityBadge(task.priority)}
                {task.project_name && (
                  <span className="px-2 py-0.5 rounded text-xs bg-indigo-500/15 text-indigo-300 border border-indigo-500/20">
                    Project: {task.project_name}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-400">
                  {task.department_code} — {task.department_name}
                </span>
              </div>
              <h2 className="text-xl font-bold text-white tracking-tight">{task.title}</h2>
            </div>
          )}
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        {loading || !task ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading specifications and history...</div>
        ) : (
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            {error && (
              <div className="p-3 text-sm text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* LangGraph Multi-Agent Orchestration Engine Banner */}
            {task.status !== 'COMPLETED' && (
              <div className="p-4 bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-blue-950/40 border border-indigo-500/40 rounded-xl space-y-3 shadow-lg">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-400">
                      <Cpu className="w-5 h-5 animate-pulse" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-indigo-400" />
                        LangGraph Multi-Agent Orchestration Triad
                      </h4>
                      <p className="text-xs text-slate-400">
                        Autonomous Manager (Supervision), Researcher (Tool Execution), and Reviewer (Quality Verification).
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleExecuteOrchestration}
                    disabled={isOrchestrating || actionLoading}
                    className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition shadow-md shadow-indigo-600/25 shrink-0"
                  >
                    <Bot className="w-4 h-4" />
                    {isOrchestrating ? 'Orchestrating Workflow...' : 'Execute 3-Agent Triad'}
                  </button>
                </div>

                {/* Workflow Status Inspector if Active */}
                {wfStatus && wfStatus.has_workflow && (
                  <div className="pt-3 border-t border-indigo-500/20 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-indigo-400">Pipeline Status: {wfStatus.status}</span>
                        {wfStatus.iteration && (
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px]">
                            Iteration: {wfStatus.iteration}
                          </span>
                        )}
                        {wfStatus.checkpoint_id && (
                          <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 text-[10px] font-mono border border-indigo-500/20">
                            Checkpoint: {wfStatus.checkpoint_id}
                          </span>
                        )}
                      </div>
                      {wfStatus.review_verdict && (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          wfStatus.review_verdict === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}>
                          Review: {wfStatus.review_verdict}
                        </span>
                      )}
                    </div>

                    {/* Agent Roles Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="p-2.5 bg-slate-900/80 rounded-lg border border-slate-800 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400">1. Manager</span>
                        <div className="font-semibold text-white truncate">{wfStatus.manager_name || 'Executive Manager'}</div>
                        <p className="text-[11px] text-slate-400 line-clamp-2">
                          {wfStatus.manager_plan?.problem_summary || 'Task decomposition & acceptance criteria.'}
                        </p>
                      </div>

                      <div className="p-2.5 bg-slate-900/80 rounded-lg border border-slate-800 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">2. Researcher</span>
                        <div className="font-semibold text-white truncate">{wfStatus.researcher_name || 'Specialist Worker'}</div>
                        <p className="text-[11px] text-slate-400 line-clamp-2">
                          {wfStatus.research_findings?.executive_summary || 'Executed sandbox tools & synthesized deliverables.'}
                        </p>
                      </div>

                      <div className="p-2.5 bg-slate-900/80 rounded-lg border border-slate-800 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">3. Reviewer</span>
                        <div className="font-semibold text-white truncate">{wfStatus.reviewer_name || 'Quality Reviewer'}</div>
                        <p className="text-[11px] text-slate-400 line-clamp-2">
                          Verification verdict: {wfStatus.review_verdict || 'Awaiting evaluation'}
                        </p>
                      </div>
                    </div>

                    {/* Tool Execution Badges */}
                    {wfStatus.tool_calls && wfStatus.tool_calls.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <span className="text-[10px] text-slate-500 font-medium">Tools Invoked:</span>
                        {wfStatus.tool_calls.map((tc, idx) => (
                          <span
                            key={idx}
                            className={`px-2 py-0.5 rounded text-[10px] font-mono border flex items-center gap-1 ${
                              tc.success ? 'bg-cyan-950/40 text-cyan-300 border-cyan-500/30' : 'bg-rose-950/40 text-rose-300 border-rose-500/30'
                            }`}
                          >
                            <Terminal className="w-3 h-3" />
                            {tc.tool} ({tc.duration_ms}ms)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Top Action Banner for Workflow States */}
            {task.status === 'READY' && (
              <div className="p-4 bg-emerald-950/30 border border-emerald-500/30 rounded-xl flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-emerald-400">Ready for Execution</h4>
                  <p className="text-xs text-slate-400">All prerequisite dependencies are satisfied. Dispatch to assigned agent.</p>
                </div>
                <button
                  onClick={handleStartTask}
                  disabled={actionLoading}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition shadow-sm disabled:opacity-50"
                >
                  {actionLoading ? 'Starting...' : 'Start Execution'}
                </button>
              </div>
            )}

            {task.status === 'UNDER_REVIEW' && (
              <div className="p-4 bg-purple-950/30 border border-purple-500/30 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-purple-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-purple-400" />
                      Deliverables Awaiting Founder Approval
                    </h4>
                    <p className="text-xs text-slate-400">
                      The assigned agent has completed work and submitted artifacts for CEO sign-off.
                    </p>
                  </div>
                </div>

                {/* Review Notes Input */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Founder Review Notes & Feedback</label>
                  <textarea
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    rows={2}
                    placeholder="Enter approval comments or specify requested revisions..."
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    onClick={handleRequestChanges}
                    disabled={actionLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-medium transition disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Request Revisions
                  </button>
                  <button
                    onClick={handleApproveReview}
                    disabled={actionLoading}
                    className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition shadow-sm disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    Approve Deliverable
                  </button>
                </div>
              </div>
            )}

            {task.status === 'IN_PROGRESS' && (
              <div className="p-4 bg-cyan-950/30 border border-cyan-500/30 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-cyan-300">Execution In Progress</h4>
                    <p className="text-xs text-slate-400">Agent is working on this task. Submit deliverables when ready for review.</p>
                  </div>
                  {!isSubmittingDeliverable && (
                    <button
                      onClick={() => setIsSubmittingDeliverable(true)}
                      className="px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold transition shadow-sm"
                    >
                      Submit Deliverables
                    </button>
                  )}
                </div>

                {isSubmittingDeliverable && (
                  <div className="space-y-3 pt-2 border-t border-cyan-500/20">
                    <span className="text-xs font-semibold text-slate-300">Deliverables Artifacts</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={deliverableKey}
                        onChange={(e) => setDeliverableKey(e.target.value)}
                        placeholder="Artifact Key (e.g. document_url, metrics)"
                        className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={deliverableValue}
                          onChange={(e) => setDeliverableValue(e.target.value)}
                          placeholder="Artifact Value or Path"
                          className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={addDeliverableField}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-lg"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <textarea
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      rows={2}
                      placeholder="Submission notes or summary for founder review..."
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsSubmittingDeliverable(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmitDeliverables}
                        disabled={actionLoading}
                        className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                      >
                        {actionLoading ? 'Submitting...' : 'Send for CEO Review'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Specifications & Assigned Agent Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Left 2 Cols: Description & Specs */}
              <div className="md:col-span-2 space-y-4">
                <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-xl space-y-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Specifications</span>
                  <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {task.description || 'No detailed specifications provided.'}
                  </p>
                </div>

                {/* Prerequisite Dependencies */}
                <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      Prerequisite Dependencies ({task.dependencies?.length || 0})
                    </span>
                    {!isAddingDep && task.status !== 'COMPLETED' && (
                      <button
                        onClick={() => setIsAddingDep(true)}
                        className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Dependency
                      </button>
                    )}
                  </div>

                  {/* Add Dep Picker */}
                  {isAddingDep && (
                    <div className="p-3 bg-slate-900/80 border border-indigo-500/30 rounded-lg space-y-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={selectedDepId}
                          onChange={(e) => setSelectedDepId(e.target.value)}
                          className="flex-1 px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white"
                        >
                          <option value="">Select prerequisite task...</option>
                          {availableTasks
                            .filter((t) => t.id !== task.id)
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.title} ({t.status})
                              </option>
                            ))}
                        </select>
                        <button
                          onClick={handleAddDependency}
                          disabled={actionLoading || !selectedDepId}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium"
                        >
                          Add
                        </button>
                        <button
                          onClick={() => setIsAddingDep(false)}
                          className="px-2 py-1.5 text-xs text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Circular dependency graph cycles are automatically detected and prevented.
                      </p>
                    </div>
                  )}

                  {/* Dep List */}
                  {(!task.dependencies || task.dependencies.length === 0) ? (
                    <p className="text-xs text-slate-500 italic">No prerequisites. Task can execute immediately.</p>
                  ) : (
                    <div className="space-y-2">
                      {task.dependencies.map((dep) => {
                        const isSatisfied = dep.depends_on_task_status === 'COMPLETED';
                        return (
                          <div
                            key={dep.id}
                            className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {isSatisfied ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                              )}
                              <span className="text-white font-medium truncate">
                                {dep.depends_on_task_title || dep.depends_on_task_id}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded ${
                                  isSatisfied
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'bg-amber-500/20 text-amber-400'
                                }`}
                              >
                                {dep.depends_on_task_status || 'PENDING'}
                              </span>
                            </div>
                            {task.status !== 'COMPLETED' && (
                              <button
                                onClick={() => handleRemoveDependency(dep.depends_on_task_id)}
                                className="text-slate-500 hover:text-rose-400 p-1"
                                title="Remove dependency"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Deliverables Output Artifacts */}
                <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-xl space-y-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Deliverables & Artifacts
                  </span>
                  {Object.keys(deliverablesObj).length === 0 ? (
                    <p className="text-xs text-slate-500 italic">No output deliverables generated yet.</p>
                  ) : (
                    <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
                      <pre className="text-xs text-cyan-300 font-mono overflow-x-auto">
                        {JSON.stringify(deliverablesObj, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>

              {/* Right 1 Col: Assigned Agent & Metadata */}
              <div className="space-y-4">
                {/* Agent Card */}
                <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-xl space-y-3">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Assigned Agent</span>
                  {task.assigned_agent_id ? (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300 font-bold text-sm">
                        {task.assigned_agent_avatar ? (
                          <img src={task.assigned_agent_avatar} alt="avatar" className="w-full h-full rounded-full object-cover" />
                        ) : (
                          task.assigned_agent_name?.substring(0, 2).toUpperCase() || 'AG'
                        )}
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-white">{task.assigned_agent_name}</h4>
                        <span className="text-xs text-indigo-400 font-mono">@{task.assigned_agent_callsign}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 italic">Unassigned (General Pool)</div>
                  )}
                </div>

                {/* Timeline & Metadata */}
                <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-xl space-y-3 text-xs">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Lifecycle Info</span>
                  <div className="space-y-2 text-slate-300">
                    <div className="flex justify-between">
                      <span className="text-slate-500">CEO Approval:</span>
                      <span className={task.requires_approval ? 'text-emerald-400' : 'text-slate-400'}>
                        {task.requires_approval ? 'Required' : 'Autonomous'}
                      </span>
                    </div>
                    {task.approved_by && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Approved By:</span>
                        <span className="text-emerald-400 font-semibold">{task.approved_by}</span>
                      </div>
                    )}
                    {task.deadline && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Target Deadline:</span>
                        <span>{new Date(task.deadline).toLocaleDateString()}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-500">Created:</span>
                      <span>{new Date(task.created_at).toLocaleDateString()}</span>
                    </div>
                    {task.started_at && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Started:</span>
                        <span>{new Date(task.started_at).toLocaleDateString()}</span>
                      </div>
                    )}
                    {task.completed_at && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Completed:</span>
                        <span>{new Date(task.completed_at).toLocaleDateString()}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* History Timeline */}
                <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-xl space-y-3">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-slate-400" />
                    Audit Trail ({task.history?.length || 0})
                  </span>
                  <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                    {task.history && task.history.length > 0 ? (
                      task.history.map((h, i) => (
                        <div key={i} className="text-[11px] p-2 rounded bg-slate-900/60 border border-slate-800/80">
                          <div className="flex items-center justify-between text-slate-400">
                            <span className="font-semibold text-indigo-400">{h.action}</span>
                            <span className="text-[10px] text-slate-500">{new Date(h.timestamp).toLocaleTimeString()}</span>
                          </div>
                          {h.note && <p className="text-slate-300 mt-0.5">{h.note}</p>}
                          <div className="text-[10px] text-slate-500 mt-1">By: {h.actor}</div>
                        </div>
                      ))
                    ) : (
                      <span className="text-xs text-slate-600 italic">No events logged.</span>
                    )}
                  </div>
                </div>

                {/* Task-Linked Communication Thread */}
                <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-400" />
                      Task Discussion Thread ({taskMessages.length})
                    </span>
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                    {taskMessages.length > 0 ? (
                      taskMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className="text-[11px] p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 space-y-1"
                        >
                          <div className="flex items-center justify-between text-slate-400">
                            <span className="font-semibold text-indigo-300">
                              {msg.sender_type === 'CEO' ? 'Founder (You)' : msg.sender_name || 'Agent'}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {new Date(msg.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-slate-200">{msg.content}</p>
                        </div>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500 italic">No task comments yet.</span>
                    )}
                  </div>

                  {/* Comment Input */}
                  <form onSubmit={handleSendTaskMessage} className="flex gap-2 pt-2 border-t border-slate-800/80">
                    <input
                      type="text"
                      placeholder="Comment on task deliverables or add instructions..."
                      value={newMsgText}
                      onChange={(e) => setNewMsgText(e.target.value)}
                      className="flex-1 px-3 py-1.5 text-xs bg-slate-900 border border-slate-700/80 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={!newMsgText.trim() || isSendingMsg}
                      className="p-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-900/60 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
