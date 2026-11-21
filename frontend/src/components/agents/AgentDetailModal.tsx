import React, { useState, useEffect } from 'react';
import {
  X,
  Bot,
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
  AlertCircle,
  CheckCircle2,
  Edit3,
  Save,
} from 'lucide-react';
import { AgentDetail } from '../../types/agent';
import { agentApi } from '../../api/agentApi';

interface AgentDetailModalProps {
  enterpriseId: string;
  agentId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onAgentUpdated: () => void;
  onSelectAgent: (agentId: string) => void;
}

export const AgentDetailModal: React.FC<AgentDetailModalProps> = ({
  enterpriseId,
  agentId,
  isOpen,
  onClose,
  onAgentUpdated,
  onSelectAgent,
}) => {
  const [agent, setAgent] = useState<AgentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Tabs: 'OVERVIEW' | 'HIERARCHY' | 'PERMISSIONS' | 'AUDIT'
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'HIERARCHY' | 'PERMISSIONS' | 'AUDIT'>('OVERVIEW');

  // Edit Mode for instructions & permissions
  const [isEditing, setIsEditing] = useState(false);
  const [editablePrompt, setEditablePrompt] = useState('');
  const [editableThreshold, setEditableThreshold] = useState<number>(50);
  const [editableDailyBudget, setEditableDailyBudget] = useState<number>(100);
  const [editableCanDelegate, setEditableCanDelegate] = useState<boolean>(true);
  const [editableRequiresApproval, setEditableRequiresApproval] = useState<boolean>(false);
  const [editableAllowedTools, setEditableAllowedTools] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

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

  const handleLifecycleAction = async (action: 'activate' | 'pause' | 'resume' | 'terminate' | 'reset' | 'recommission') => {
    if (!agent) return;
    if (action === 'terminate') {
      const confirmed = window.confirm(
        `Are you sure you want to terminate AI Employee "${agent.name}" (${agent.callsign})? The agent will no longer execute tasks until recommissioned.`
      );
      if (!confirmed) return;
    }

    setError(null);
    try {
      const updated = await agentApi.transitionLifecycle(enterpriseId, agent.id, {
        action,
        reason: `Founder executed manual ${action} action.`,
      });
      setAgent(updated);
      setActionSuccess(`Agent status changed to ${updated.status}.`);
      onAgentUpdated();
      setTimeout(() => setActionSuccess(null), 3500);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || `Action ${action} failed.`);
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
      setActionSuccess('Agent configuration and security permissions updated.');
      onAgentUpdated();
      setTimeout(() => setActionSuccess(null), 3500);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to update agent configuration.');
    } finally {
      setIsSaving(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'IDLE':
        return 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50';
      case 'PAUSED':
        return 'bg-amber-950/80 text-amber-300 border-amber-500/50';
      case 'TERMINATED':
        return 'bg-red-950/80 text-red-300 border-red-500/50';
      case 'REASONING':
      case 'EXECUTING_TOOL':
        return 'bg-blue-950/80 text-blue-300 border-blue-500/50 animate-pulse';
      case 'FAILED':
        return 'bg-rose-950/80 text-rose-300 border-rose-500/50';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const LevelIcon = agent?.role_level === 'EXECUTIVE' ? Crown : agent?.role_level === 'MANAGERIAL' ? Shield : Cpu;

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden text-slate-200">
        {/* Modal Top Header */}
        <div className="p-5 border-b border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative">
              {agent?.avatar_url ? (
                <img
                  src={agent.avatar_url}
                  alt={agent.name}
                  className="w-13 h-13 rounded-2xl bg-slate-800 border border-slate-700 p-1 shadow-md object-contain"
                />
              ) : (
                <div className="w-13 h-13 rounded-2xl bg-blue-600/10 border border-blue-500/20 text-blue-400 flex items-center justify-center">
                  <Bot className="w-7 h-7" />
                </div>
              )}
              <span
                className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-slate-950 ${
                  agent?.status === 'IDLE'
                    ? 'bg-emerald-400'
                    : agent?.status === 'PAUSED'
                    ? 'bg-amber-400'
                    : agent?.status === 'TERMINATED'
                    ? 'bg-red-500'
                    : 'bg-blue-400'
                }`}
              />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white tracking-tight">{agent?.name}</h3>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-800 font-semibold">
                  {agent?.callsign}
                </span>
                {agent && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusBadge(agent.status)}`}>
                    {agent.status}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                <span className="flex items-center gap-1 text-slate-300">
                  <LevelIcon className="w-3.5 h-3.5 text-blue-400" />
                  {agent?.role_title} ({agent?.role_level})
                </span>
                <span>•</span>
                <span className="font-mono text-slate-400">{agent?.department_name} [{agent?.department_code}]</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Lifecycle Action Controls */}
            {agent && (
              <div className="flex items-center gap-1.5 mr-2">
                {agent.status === 'PAUSED' && (
                  <button
                    onClick={() => handleLifecycleAction('resume')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 shadow-sm transition"
                    title="Resume Agent"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume
                  </button>
                )}

                {agent.status !== 'PAUSED' && agent.status !== 'TERMINATED' && (
                  <button
                    onClick={() => handleLifecycleAction('pause')}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-900/40 text-xs font-semibold flex items-center gap-1 transition"
                    title="Pause Agent"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </button>
                )}

                {agent.status === 'TERMINATED' && (
                  <button
                    onClick={() => handleLifecycleAction('recommission')}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Recommission
                  </button>
                )}

                {agent.status !== 'TERMINATED' && (
                  <button
                    onClick={() => handleLifecycleAction('terminate')}
                    className="px-3 py-1.5 rounded-xl bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-800/40 text-xs font-semibold flex items-center gap-1 transition"
                    title="Terminate Agent"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    Terminate
                  </button>
                )}
              </div>
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Notices */}
        {actionSuccess && (
          <div className="px-5 py-2.5 bg-emerald-950/60 border-b border-emerald-800/60 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}
        {error && (
          <div className="px-5 py-2.5 bg-red-950/60 border-b border-red-800/60 text-red-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 px-5 gap-4 bg-slate-950/40 text-xs">
          <button
            onClick={() => setActiveTab('OVERVIEW')}
            className={`py-3 font-semibold flex items-center gap-1.5 border-b-2 transition ${
              activeTab === 'OVERVIEW'
                ? 'border-blue-500 text-blue-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileCode className="w-4 h-4" />
            Instructions & Persona
          </button>
          <button
            onClick={() => setActiveTab('HIERARCHY')}
            className={`py-3 font-semibold flex items-center gap-1.5 border-b-2 transition ${
              activeTab === 'HIERARCHY'
                ? 'border-blue-500 text-blue-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            Reporting Chain ({agent?.subordinates.length || 0} Subordinates)
          </button>
          <button
            onClick={() => setActiveTab('PERMISSIONS')}
            className={`py-3 font-semibold flex items-center gap-1.5 border-b-2 transition ${
              activeTab === 'PERMISSIONS'
                ? 'border-blue-500 text-blue-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-4 h-4" />
            Tools & Permissions
          </button>
          <button
            onClick={() => setActiveTab('AUDIT')}
            className={`py-3 font-semibold flex items-center gap-1.5 border-b-2 transition ${
              activeTab === 'AUDIT'
                ? 'border-blue-500 text-blue-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            Lifecycle Audit Trail
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-7 h-7 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
              <span>Loading agent specifications...</span>
            </div>
          ) : !agent ? (
            <div className="py-12 text-center text-slate-400">Agent record not found.</div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW & INSTRUCTIONS */}
              {activeTab === 'OVERVIEW' && (
                <div className="space-y-5">
                  {/* Quick Metadata Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-slate-950/70 border border-slate-800 p-3 rounded-xl">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1">
                        Inference Model
                      </span>
                      <span className="font-mono font-semibold text-slate-200 truncate block">
                        {agent.model_name}
                      </span>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 p-3 rounded-xl">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1">
                        Memory Reference
                      </span>
                      <span className="font-mono text-blue-400 font-semibold truncate block">
                        {agent.memory_reference}
                      </span>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 p-3 rounded-xl">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1">
                        Token Usage
                      </span>
                      <span className="font-mono text-emerald-400 font-semibold truncate block">
                        {agent.total_tokens_consumed.toLocaleString()} tokens
                      </span>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 p-3 rounded-xl">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1">
                        Daily Budget Cap
                      </span>
                      <span className="font-mono text-amber-400 font-semibold truncate block">
                        ${agent.scoped_permissions.max_daily_budget_usd.toFixed(2)} USD
                      </span>
                    </div>
                  </div>

                  {/* System Prompt / Persona */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
                        <FileCode className="w-3.5 h-3.5 text-blue-400" />
                        Dynamic System Instructions
                      </h4>
                      {!isEditing ? (
                        <button
                          onClick={() => setIsEditing(true)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium flex items-center gap-1 transition"
                        >
                          <Edit3 className="w-3 h-3 text-blue-400" />
                          Edit Prompt
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={handleSaveConfig}
                            disabled={isSaving}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 transition"
                          >
                            <Save className="w-3 h-3" />
                            {isSaving ? 'Saving...' : 'Save Changes'}
                          </button>
                          <button
                            onClick={() => {
                              setIsEditing(false);
                              setEditablePrompt(agent.system_prompt);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 text-[11px] transition"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <textarea
                        rows={12}
                        value={editablePrompt}
                        onChange={(e) => setEditablePrompt(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3.5 text-slate-200 font-mono text-xs focus:outline-none focus:border-blue-500 leading-relaxed"
                      />
                    ) : (
                      <pre className="p-4 bg-slate-950/80 border border-slate-800/90 rounded-xl text-slate-300 text-xs font-mono whitespace-pre-wrap leading-relaxed max-h-[280px] overflow-y-auto">
                        {agent.system_prompt}
                      </pre>
                    )}
                  </div>

                  {/* Capabilities & KPIs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        Domain Capabilities
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {agent.capabilities.length > 0 ? (
                          agent.capabilities.map((c, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 font-mono text-[11px]"
                            >
                              {c}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-500 italic">No explicit capabilities tags.</span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        Key Performance Indicators (KPIs)
                      </h4>
                      <ul className="space-y-1">
                        {agent.kpis.length > 0 ? (
                          agent.kpis.map((k, i) => (
                            <li key={i} className="text-[11px] text-cyan-300 bg-cyan-950/20 p-1.5 rounded border border-cyan-900/30">
                              • {k}
                            </li>
                          ))
                        ) : (
                          <span className="text-slate-500 italic">No KPIs assigned.</span>
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: REPORTING CHAIN */}
              {activeTab === 'HIERARCHY' && (
                <div className="space-y-6">
                  {/* Supervisor */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      Reporting Supervisor / Manager
                    </h4>
                    {agent.supervisor ? (
                      <div
                        onClick={() => onSelectAgent(agent.supervisor!.id)}
                        className="bg-slate-950/80 border border-slate-800 hover:border-blue-500/50 p-4 rounded-xl flex items-center justify-between cursor-pointer transition group"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center">
                            <Crown className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-white group-hover:text-blue-400 transition">
                                {agent.supervisor.name}
                              </span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-400">
                                {agent.supervisor.callsign}
                              </span>
                            </div>
                            <span className="text-xs text-slate-400">{agent.supervisor.role_title}</span>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusBadge(agent.supervisor.status)}`}>
                          {agent.supervisor.status}
                        </span>
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-950/40 border border-slate-800 rounded-xl text-slate-400 italic">
                        None — this agent is the root executive position reporting directly to the Human Founder / CEO.
                      </div>
                    )}
                  </div>

                  {/* Direct Subordinates */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      Direct Reports ({agent.subordinates.length})
                    </h4>
                    {agent.subordinates.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {agent.subordinates.map((sub) => (
                          <div
                            key={sub.id}
                            onClick={() => onSelectAgent(sub.id)}
                            className="bg-slate-950/80 border border-slate-800 hover:border-blue-500/50 p-3.5 rounded-xl flex items-center justify-between cursor-pointer transition group"
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center font-bold text-xs">
                                <Cpu className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-white group-hover:text-blue-400 transition text-xs">
                                    {sub.name}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400">
                                    [{sub.callsign}]
                                  </span>
                                </div>
                                <span className="text-[11px] text-slate-400 truncate max-w-[170px] block">
                                  {sub.role_title}
                                </span>
                              </div>
                            </div>
                            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold border ${getStatusBadge(sub.status)}`}>
                              {sub.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-950/40 border border-slate-800 rounded-xl text-slate-400 italic">
                        No direct subordinate employees report to this role.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: TOOLS & PERMISSIONS */}
              {activeTab === 'PERMISSIONS' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold text-white">Operational Tool Sandboxing & Budget Limits</h4>
                      <p className="text-[11px] text-slate-400">Enforce autonomous spending caps and tool whitelists.</p>
                    </div>
                    {!isEditing && (
                      <button
                        onClick={() => setIsEditing(true)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium flex items-center gap-1 transition"
                      >
                        <Edit3 className="w-3 h-3 text-blue-400" />
                        Edit Permissions
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Tool Whitelist */}
                    <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5" />
                          Authorized Tools Whitelist
                        </span>
                      </div>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editableAllowedTools}
                          onChange={(e) => setEditableAllowedTools(e.target.value)}
                          placeholder="file_reader, web_search, document_summarizer"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                        />
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {agent.tool_access.allowed_tools.map((t, i) => (
                            <span key={i} className="px-2 py-0.5 rounded bg-emerald-950/30 text-emerald-300 border border-emerald-800/40 font-mono text-[11px]">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Denied Blacklist */}
                    <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl space-y-2">
                      <span className="text-xs font-semibold text-rose-400 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" />
                        Denied Blacklist (Zero-Trust)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {agent.tool_access.denied_tools.map((t, i) => (
                          <span key={i} className="px-2 py-0.5 rounded bg-rose-950/30 text-rose-300 border border-rose-800/40 font-mono text-[11px]">
                            {t}
                          </span>
                        ))}
                      </div>
                      <p className="text-[10px] text-slate-500 italic mt-1">
                        Blacklisted tools take strict precedence over any granted permissions.
                      </p>
                    </div>
                  </div>

                  {/* Scoped Budget & Governance Thresholds */}
                  <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl space-y-4">
                    <h5 className="font-semibold text-slate-300 flex items-center gap-1.5 text-xs">
                      <Coins className="w-4 h-4 text-amber-400" />
                      Financial & Delegation Scopes
                    </h5>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Single-Action Approval Threshold (USD)
                        </label>
                        {isEditing ? (
                          <input
                            type="number"
                            value={editableThreshold}
                            onChange={(e) => setEditableThreshold(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                          />
                        ) : (
                          <div className="font-mono text-sm text-white font-semibold">
                            ${agent.scoped_permissions.approval_threshold_usd.toFixed(2)} USD
                          </div>
                        )}
                        <span className="text-[10px] text-slate-500">Expenditures above this require CEO approval.</span>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Max Daily Cumulative Budget (USD)
                        </label>
                        {isEditing ? (
                          <input
                            type="number"
                            value={editableDailyBudget}
                            onChange={(e) => setEditableDailyBudget(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                          />
                        ) : (
                          <div className="font-mono text-sm text-white font-semibold">
                            ${agent.scoped_permissions.max_daily_budget_usd.toFixed(2)} USD
                          </div>
                        )}
                        <span className="text-[10px] text-slate-500">Rolling 24-hour spending limit.</span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 pt-2 border-t border-slate-800">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isEditing}
                          checked={isEditing ? editableCanDelegate : agent.scoped_permissions.can_delegate_tasks}
                          onChange={(e) => setEditableCanDelegate(e.target.checked)}
                          className="rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-xs text-slate-300">Authorized to delegate tasks to subordinates</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isEditing}
                          checked={isEditing ? editableRequiresApproval : agent.scoped_permissions.requires_founder_approval}
                          onChange={(e) => setEditableRequiresApproval(e.target.checked)}
                          className="rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-xs text-slate-300">Enforce human founder approval for mutations</span>
                      </label>
                    </div>

                    {isEditing && (
                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                        <button
                          onClick={() => setIsEditing(false)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSaveConfig}
                          disabled={isSaving}
                          className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {isSaving ? 'Saving...' : 'Apply Security Rules'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: LIFECYCLE AUDIT TRAIL */}
              {activeTab === 'AUDIT' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <History className="w-4 h-4 text-blue-400" />
                      State Machine Audit Log ({agent.lifecycle_history.length} Events)
                    </h4>
                    <span className="text-[11px] text-slate-500 font-mono">Immutable Log</span>
                  </div>

                  <div className="space-y-2.5">
                    {agent.lifecycle_history.slice().reverse().map((event, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-950/70 border border-slate-800/80 p-3.5 rounded-xl flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-blue-400 font-mono text-[11px]">
                              {event.action}
                            </span>
                            <span className="text-slate-500">→</span>
                            <span className={`px-2 py-0.2 rounded text-[10px] font-semibold border ${getStatusBadge(event.to_status)}`}>
                              {event.to_status}
                            </span>
                            {event.from_status && (
                              <span className="text-[10px] text-slate-500">
                                (from {event.from_status})
                              </span>
                            )}
                          </div>
                          <p className="text-slate-300 text-[11px]">{event.reason || 'No description provided.'}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[10px] font-mono text-slate-500 block">
                            {new Date(event.timestamp).toLocaleString()}
                          </span>
                          <span className="text-[9px] font-mono text-slate-600">
                            actor: {event.actor_id || 'SYSTEM'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
