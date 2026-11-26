import React, { useState, useEffect } from 'react';
import {
  X,
  Play,
  Pause,
  UserX,
  RotateCcw,
  Shield,
  Wrench,
  History,
  Crown,
  Cpu,
  Layers,
  Coins,
  FileCode,
  Edit3,
  Save,
  MessageSquare,
} from 'lucide-react';
import { AgentDetail } from '../../types/agent';
import { agentApi } from '../../api/agentApi';
import { Avatar, Badge, Button, ConfirmDialog, Tabs, Skeleton } from '../ui';
import { getAgentStatusMeta } from '../../utils/status';
import { toast } from '../../stores/useToastStore';

interface AgentDetailModalProps {
  enterpriseId: string;
  agentId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onAgentUpdated: () => void;
  onSelectAgent: (agentId: string) => void;
  onMessageAgent?: (agentId: string, agentName: string) => void;
}

export const AgentDetailModal: React.FC<AgentDetailModalProps> = ({
  enterpriseId,
  agentId,
  isOpen,
  onClose,
  onAgentUpdated,
  onSelectAgent,
  onMessageAgent,
}) => {
  const [agent, setAgent] = useState<AgentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isTerminateConfirmOpen, setIsTerminateConfirmOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'HIERARCHY' | 'PERMISSIONS' | 'AUDIT'>('OVERVIEW');

  const [isEditing, setIsEditing] = useState(false);
  const [editablePrompt, setEditablePrompt] = useState('');
  const [editableThreshold, setEditableThreshold] = useState<number>(50);
  const [editableDailyBudget, setEditableDailyBudget] = useState<number>(100);
  const [editableCanDelegate, setEditableCanDelegate] = useState<boolean>(true);
  const [editableRequiresApproval, setEditableRequiresApproval] = useState<boolean>(false);
  const [editableAllowedTools, setEditableAllowedTools] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !agentId) {
      setAgent(null);
      setIsEditing(false);
      setError(null);
      return;
    }

    const fetchAgent = async () => {
      setLoading(true);
      setError(null);
      try {
        const detail = await agentApi.getAgent(enterpriseId, agentId);
        setAgent(detail);
        setEditablePrompt(detail.system_prompt);
        setEditableThreshold(detail.scoped_permissions.approval_threshold_usd);
        setEditableDailyBudget(detail.scoped_permissions.max_daily_budget_usd);
        setEditableCanDelegate(detail.scoped_permissions.can_delegate_tasks);
        setEditableRequiresApproval(detail.scoped_permissions.requires_founder_approval);
        setEditableAllowedTools(detail.tool_access.allowed_tools.join(', '));
      } catch (err: any) {
        setError(err.response?.data?.detail || err.message || 'Failed to load agent profile.');
      } finally {
        setLoading(false);
      }
    };

    fetchAgent();
  }, [isOpen, agentId, enterpriseId]);

  if (!isOpen || !agentId) return null;

  const handleLifecycleAction = async (
    action: 'activate' | 'pause' | 'resume' | 'terminate' | 'reset' | 'recommission'
  ) => {
    if (!agent) return;
    setError(null);
    try {
      const updated = await agentApi.transitionLifecycle(enterpriseId, agent.id, {
        action,
        reason: `Founder executed manual ${action} action.`,
      });
      setAgent(updated);
      toast.success(`Agent status updated to ${updated.status}`);
      onAgentUpdated();
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || `Action ${action} failed.`;
      setError(msg);
      toast.error('Lifecycle transition failed', msg);
    }
  };

  const handleSaveConfig = async () => {
    if (!agent) return;
    setIsSaving(true);
    setError(null);
    try {
      const allowedToolsList = editableAllowedTools
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const updated = await agentApi.updateAgent(enterpriseId, agent.id, {
        system_prompt: editablePrompt,
        tool_access: {
          allowed_tools: allowedToolsList,
          denied_tools: agent.tool_access.denied_tools,
        },
        scoped_permissions: {
          approval_threshold_usd: Number(editableThreshold),
          max_daily_budget_usd: Number(editableDailyBudget),
          can_delegate_tasks: editableCanDelegate,
          can_hire_subordinates: agent.scoped_permissions.can_hire_subordinates,
          requires_founder_approval: editableRequiresApproval,
          allowed_scopes: agent.scoped_permissions.allowed_scopes,
        },
      });

      setAgent(updated);
      setIsEditing(false);
      toast.success('Agent instructions & permissions saved');
      onAgentUpdated();
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Failed to update agent configuration.';
      setError(msg);
      toast.error('Failed to save agent configuration', msg);
    } finally {
      setIsSaving(false);
    }
  };

  const statusMeta = agent ? getAgentStatusMeta(agent.status) : null;
  const LevelIcon =
    agent?.role_level === 'EXECUTIVE' ? Crown : agent?.role_level === 'MANAGERIAL' ? Shield : Cpu;

  return (
    <div
      className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px] z-50 flex justify-end animate-fadeIn"
      onClick={onClose}
    >
      {/* Slide-Over Profile Drawer */}
      <div
        className="w-full max-w-2xl h-full bg-white border-l border-slate-200 shadow-modal flex flex-col overflow-hidden text-slate-900 animate-slideInRight"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drawer Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200/80 bg-slate-50/70 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar
              name={agent?.name || 'AI'}
              src={agent?.avatar_url}
              status={agent?.status}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  {agent?.name || 'Loading...'}
                </h3>
                {agent && (
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200 font-semibold">
                    {agent.callsign}
                  </span>
                )}
                {statusMeta && (
                  <Badge tone={statusMeta.tone} dot pulse={statusMeta.pulse}>
                    {statusMeta.label}
                  </Badge>
                )}
              </div>
              {agent && (
                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
                  <span className="flex items-center gap-1 text-slate-700 font-medium">
                    <LevelIcon className="w-3.5 h-3.5 text-indigo-600" />
                    {agent.role_title}
                  </span>
                  <span>•</span>
                  <span>
                    {agent.department_name} ({agent.department_code})
                  </span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg hover:bg-slate-200/60 text-slate-400 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        {agent && (
          <div className="px-5 sm:px-6 py-2.5 border-b border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {agent.status === 'PAUSED' && (
                <Button
                  variant="success"
                  size="xs"
                  leftIcon={<Play className="w-3 h-3" />}
                  onClick={() => handleLifecycleAction('resume')}
                >
                  Resume Agent
                </Button>
              )}
              {agent.status !== 'PAUSED' && agent.status !== 'TERMINATED' && (
                <Button
                  variant="outline"
                  size="xs"
                  leftIcon={<Pause className="w-3 h-3 text-amber-600" />}
                  onClick={() => handleLifecycleAction('pause')}
                >
                  Pause
                </Button>
              )}
              {agent.status === 'TERMINATED' && (
                <Button
                  variant="primary"
                  size="xs"
                  leftIcon={<RotateCcw className="w-3 h-3" />}
                  onClick={() => handleLifecycleAction('recommission')}
                >
                  Recommission
                </Button>
              )}
              {agent.status !== 'TERMINATED' && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                  leftIcon={<UserX className="w-3 h-3" />}
                  onClick={() => setIsTerminateConfirmOpen(true)}
                >
                  Terminate
                </Button>
              )}
            </div>

            {onMessageAgent && (
              <Button
                variant="secondary"
                size="xs"
                leftIcon={<MessageSquare className="w-3 h-3 text-indigo-600" />}
                onClick={() => {
                  onClose();
                  onMessageAgent(agent.id, agent.name);
                }}
              >
                Direct Message
              </Button>
            )}
          </div>
        )}

        {/* Drawer Tabs */}
        <div className="px-5 sm:px-6 pt-2 bg-slate-50/50 border-b border-slate-200/80">
          <Tabs
            variant="underline"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: 'OVERVIEW', label: 'Instructions & Persona', icon: <FileCode className="w-3.5 h-3.5" /> },
              {
                id: 'HIERARCHY',
                label: 'Reporting Chain',
                badge: agent?.subordinates.length ?? 0,
                icon: <Layers className="w-3.5 h-3.5" />,
              },
              { id: 'PERMISSIONS', label: 'Tools & Permissions', icon: <Shield className="w-3.5 h-3.5" /> },
              { id: 'AUDIT', label: 'Audit Trail', icon: <History className="w-3.5 h-3.5" /> },
            ]}
          />
        </div>

        {/* Error banner */}
        {error && (
          <div className="px-6 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-700 text-xs font-medium">
            {error}
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-xs">
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Skeleton className="h-16" />
                <Skeleton className="h-16" />
                <Skeleton className="h-16" />
                <Skeleton className="h-16" />
              </div>
              <Skeleton className="h-48" />
            </div>
          ) : !agent ? (
            <div className="py-12 text-center text-slate-500">Agent record not found.</div>
          ) : (
            <>
              {activeTab === 'OVERVIEW' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-xl">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
                        Model
                      </span>
                      <span className="font-mono font-semibold text-slate-800 truncate block">
                        {agent.model_name}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-xl">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
                        Memory Space
                      </span>
                      <span className="font-mono text-indigo-600 font-semibold truncate block">
                        {agent.memory_reference}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-xl">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
                        Tokens Used
                      </span>
                      <span className="font-mono text-emerald-700 font-semibold truncate block tabular-nums">
                        {agent.total_tokens_consumed.toLocaleString()}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-xl">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
                        Daily Budget Cap
                      </span>
                      <span className="font-mono text-amber-700 font-semibold truncate block tabular-nums">
                        ${agent.scoped_permissions.max_daily_budget_usd.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* System Prompt */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        System Instructions
                      </h4>
                      {!isEditing ? (
                        <Button
                          variant="outline"
                          size="xs"
                          leftIcon={<Edit3 className="w-3 h-3 text-indigo-600" />}
                          onClick={() => setIsEditing(true)}
                        >
                          Edit Prompt
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => {
                              setIsEditing(false);
                              setEditablePrompt(agent.system_prompt);
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="success"
                            size="xs"
                            loading={isSaving}
                            leftIcon={<Save className="w-3 h-3" />}
                            onClick={handleSaveConfig}
                          >
                            Save
                          </Button>
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <textarea
                        rows={11}
                        value={editablePrompt}
                        onChange={(e) => setEditablePrompt(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3.5 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 leading-relaxed"
                      />
                    ) : (
                      <pre className="p-4 bg-slate-50 border border-slate-200/90 rounded-xl text-slate-800 text-xs font-mono whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                        {agent.system_prompt}
                      </pre>
                    )}
                  </div>

                  {/* Capabilities & KPIs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                        Domain Capabilities
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {agent.capabilities.length > 0 ? (
                          agent.capabilities.map((c, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-mono text-[11px]"
                            >
                              {c}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400">None explicitly tagged.</span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                        Assigned KPIs
                      </h4>
                      <ul className="space-y-1.5">
                        {agent.kpis.length > 0 ? (
                          agent.kpis.map((k, i) => (
                            <li
                              key={i}
                              className="text-[11px] text-indigo-800 bg-indigo-50/70 px-2.5 py-1.5 rounded-lg border border-indigo-200/80 font-medium"
                            >
                              • {k}
                            </li>
                          ))
                        ) : (
                          <span className="text-slate-400">No KPIs assigned.</span>
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'HIERARCHY' && (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Reporting Manager
                    </h4>
                    {agent.supervisor ? (
                      <div
                        onClick={() => onSelectAgent(agent.supervisor!.id)}
                        className="bg-white border border-slate-200 hover:border-indigo-400 hover:shadow-card p-4 rounded-xl flex items-center justify-between cursor-pointer transition group"
                      >
                        <div className="flex items-center gap-3">
                          <Avatar name={agent.supervisor.name} status={agent.supervisor.status} size="md" />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 group-hover:text-indigo-600 transition">
                                {agent.supervisor.name}
                              </span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                {agent.supervisor.callsign}
                              </span>
                            </div>
                            <span className="text-xs text-slate-500">{agent.supervisor.role_title}</span>
                          </div>
                        </div>
                        <Badge tone={getAgentStatusMeta(agent.supervisor.status).tone} dot>
                          {getAgentStatusMeta(agent.supervisor.status).label}
                        </Badge>
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-600">
                        Root executive role reporting directly to Founder / CEO.
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Direct Subordinates ({agent.subordinates.length})
                    </h4>
                    {agent.subordinates.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {agent.subordinates.map((sub) => (
                          <div
                            key={sub.id}
                            onClick={() => onSelectAgent(sub.id)}
                            className="bg-white border border-slate-200 hover:border-indigo-400 hover:shadow-card p-3.5 rounded-xl flex items-center justify-between cursor-pointer transition group"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar name={sub.name} status={sub.status} size="sm" />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 group-hover:text-indigo-600 transition text-xs truncate">
                                  {sub.name}
                                </div>
                                <span className="text-[11px] text-slate-500 truncate block">
                                  {sub.role_title}
                                </span>
                              </div>
                            </div>
                            <Badge tone={getAgentStatusMeta(sub.status).tone}>
                              {sub.callsign}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-500">
                        No direct subordinate employees report to this position.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'PERMISSIONS' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        Tool Sandboxing & Governance Caps
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Manage authorized tools and autonomous budget limits.
                      </p>
                    </div>
                    {!isEditing && (
                      <Button
                        variant="outline"
                        size="xs"
                        leftIcon={<Edit3 className="w-3 h-3 text-indigo-600" />}
                        onClick={() => setIsEditing(true)}
                      >
                        Edit Rules
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl space-y-2">
                      <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5" /> Authorized Tools
                      </span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editableAllowedTools}
                          onChange={(e) => setEditableAllowedTools(e.target.value)}
                          placeholder="file_reader, web_search, document_summarizer"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {agent.tool_access.allowed_tools.map((t, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[11px]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl space-y-2">
                      <span className="text-xs font-semibold text-rose-700 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" /> Denied Blacklist
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {agent.tool_access.denied_tools.map((t, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-mono text-[11px]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl space-y-4">
                    <h5 className="font-semibold text-slate-800 flex items-center gap-1.5 text-xs">
                      <Coins className="w-4 h-4 text-amber-500" /> Financial & Delegation Boundaries
                    </h5>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] text-slate-600 font-medium mb-1">
                          Approval Threshold (USD)
                        </label>
                        {isEditing ? (
                          <input
                            type="number"
                            value={editableThreshold}
                            onChange={(e) => setEditableThreshold(Number(e.target.value))}
                            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-mono"
                          />
                        ) : (
                          <div className="font-mono text-sm text-slate-900 font-bold">
                            ${agent.scoped_permissions.approval_threshold_usd.toFixed(2)} USD
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-600 font-medium mb-1">
                          Daily Cumulative Budget (USD)
                        </label>
                        {isEditing ? (
                          <input
                            type="number"
                            value={editableDailyBudget}
                            onChange={(e) => setEditableDailyBudget(Number(e.target.value))}
                            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-mono"
                          />
                        ) : (
                          <div className="font-mono text-sm text-slate-900 font-bold">
                            ${agent.scoped_permissions.max_daily_budget_usd.toFixed(2)} USD
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 pt-2 border-t border-slate-200">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isEditing}
                          checked={
                            isEditing
                              ? editableCanDelegate
                              : agent.scoped_permissions.can_delegate_tasks
                          }
                          onChange={(e) => setEditableCanDelegate(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-xs text-slate-700 font-medium">
                          Can delegate tasks
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isEditing}
                          checked={
                            isEditing
                              ? editableRequiresApproval
                              : agent.scoped_permissions.requires_founder_approval
                          }
                          onChange={(e) => setEditableRequiresApproval(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-xs text-slate-700 font-medium">
                          Require founder approval for mutations
                        </span>
                      </label>
                    </div>

                    {isEditing && (
                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                        <Button variant="outline" size="xs" onClick={() => setIsEditing(false)}>
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          size="xs"
                          loading={isSaving}
                          leftIcon={<Save className="w-3 h-3" />}
                          onClick={handleSaveConfig}
                        >
                          Apply Security Rules
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'AUDIT' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Lifecycle Audit Trail ({agent.lifecycle_history.length})
                    </h4>
                  </div>

                  <div className="space-y-2.5">
                    {agent.lifecycle_history.slice().reverse().map((event, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-indigo-700 font-mono text-[11px]">
                              {event.action}
                            </span>
                            <span className="text-slate-400">→</span>
                            <Badge tone={getAgentStatusMeta(event.to_status).tone}>
                              {event.to_status}
                            </Badge>
                          </div>
                          <p className="text-slate-600 text-[11px]">
                            {event.reason || 'Lifecycle event logged.'}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {new Date(event.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={isTerminateConfirmOpen}
        onClose={() => setIsTerminateConfirmOpen(false)}
        onConfirm={() => {
          setIsTerminateConfirmOpen(false);
          handleLifecycleAction('terminate');
        }}
        title={`Terminate ${agent?.name}?`}
        description={`"${agent?.name}" (${agent?.callsign}) will no longer execute autonomous tasks until recommissioned.`}
        confirmLabel="Terminate Agent"
        variant="danger"
      />
    </div>
  );
};
