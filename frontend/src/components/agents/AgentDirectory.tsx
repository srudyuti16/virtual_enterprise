import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Bot,
  Sparkles,
  Search,
  Filter,
  Users,
  Shield,
  Crown,
  Cpu,
  ArrowUpRight,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { AgentSummary, AgentProvisionRequest } from '../../types/agent';
import { agentApi } from '../../api/agentApi';
import { AgentDetailModal } from './AgentDetailModal';
import { ProvisionAgentsModal } from './ProvisionAgentsModal';

interface AgentDirectoryProps {
  enterpriseId: string;
  enterpriseName: string;
  hasApprovedOrg: boolean;
  onNavigateToOrg?: () => void;
}

export const AgentDirectory: React.FC<AgentDirectoryProps> = ({
  enterpriseId,
  enterpriseName,
  hasApprovedOrg,
  onNavigateToOrg,
}) => {
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Modals
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [isProvisionModalOpen, setIsProvisionModalOpen] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await agentApi.listAgents(enterpriseId);
      setAgents(list);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to load enterprise agents.');
    } finally {
      setLoading(false);
    }
  }, [enterpriseId]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const handleProvision = async (req: AgentProvisionRequest) => {
    setIsProvisioning(true);
    setError(null);
    try {
      const provisioned = await agentApi.provisionAgents(enterpriseId, req);
      setAgents(provisioned);
      setActionSuccess(`Successfully staffed ${provisioned.length} persistent AI employees!`);
      setIsProvisionModalOpen(false);
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      throw err;
    } finally {
      setIsProvisioning(false);
    }
  };

  // Distinct departments for filter pills
  const departments = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((a) => {
      map.set(a.department_code, a.department_name);
    });
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [agents]);

  // Filtered agent list
  const filteredAgents = useMemo(() => {
    return agents.filter((a) => {
      const matchesSearch =
        searchQuery === '' ||
        a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.callsign.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.role_title.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesDept = selectedDept === 'ALL' || a.department_code === selectedDept;
      const matchesStatus = selectedStatus === 'ALL' || a.status === selectedStatus;

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [agents, searchQuery, selectedDept, selectedStatus]);

  // Statistics
  const stats = useMemo(() => {
    const total = agents.length;
    const idle = agents.filter((a) => a.status === 'IDLE').length;
    const busy = agents.filter((a) => ['REASONING', 'EXECUTING_TOOL', 'QUEUED'].includes(a.status)).length;
    const paused = agents.filter((a) => a.status === 'PAUSED').length;
    const terminated = agents.filter((a) => a.status === 'TERMINATED').length;
    return { total, idle, busy, paused, terminated };
  }, [agents]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'IDLE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'PAUSED':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'TERMINATED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'REASONING':
      case 'EXECUTING_TOOL':
        return 'bg-blue-50 text-blue-700 border-blue-200 animate-pulse';
      case 'FAILED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="p-2.5 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200">
            <Bot className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                {enterpriseName} AI Workforce Directory
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                {agents.length} Active Agents
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Persistent AI employees operating departmental mandates, supervised hierarchically
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadAgents}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition"
            title="Refresh Directory"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsProvisionModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition"
          >
            <Sparkles className="w-4 h-4" />
            Provision AI Employees
          </button>
        </div>
      </div>

      {/* Action Notices */}
      {actionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center gap-2 animate-in fade-in duration-200 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2 animate-in fade-in duration-200 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-sm">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
            Total AI Staff
          </span>
          <span className="text-lg font-bold text-slate-900">{stats.total}</span>
        </div>
        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-sm">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
            Idle & Ready
          </span>
          <span className="text-lg font-bold text-emerald-600">{stats.idle}</span>
        </div>
        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-sm">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
            Executing Tasks
          </span>
          <span className="text-lg font-bold text-blue-600">{stats.busy}</span>
        </div>
        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-sm">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
            Paused (Standby)
          </span>
          <span className="text-lg font-bold text-amber-600">{stats.paused}</span>
        </div>
        <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-sm">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1 font-semibold">
            Terminated
          </span>
          <span className="text-lg font-bold text-rose-600">{stats.terminated}</span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search employees by name, callsign, or title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {/* Department Filters */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            onClick={() => setSelectedDept('ALL')}
            className={`px-2.5 py-1 rounded-lg transition font-medium text-[11px] ${
              selectedDept === 'ALL'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
            }`}
          >
            All Departments
          </button>
          {departments.map((d) => (
            <button
              key={d.code}
              onClick={() => setSelectedDept(d.code)}
              className={`px-2.5 py-1 rounded-lg transition font-medium text-[11px] ${
                selectedDept === d.code
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              {d.code}
            </button>
          ))}
        </div>

        {/* Status Dropdown */}
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="IDLE">IDLE</option>
            <option value="PAUSED">PAUSED</option>
            <option value="TERMINATED">TERMINATED</option>
            <option value="REASONING">REASONING</option>
            <option value="EXECUTING_TOOL">EXECUTING_TOOL</option>
          </select>
        </div>
      </div>

      {/* Directory Grid */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500 bg-white border border-slate-200 rounded-2xl shadow-sm">
          <div className="w-8 h-8 border-2 border-blue-500/20 border-t-blue-600 rounded-full animate-spin" />
          <span className="text-xs">Loading AI Employee roster...</span>
        </div>
      ) : agents.length === 0 ? (
        /* Empty State */
        <div className="py-20 px-4 text-center bg-white border border-slate-200 rounded-2xl max-w-xl mx-auto space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto">
            <Users className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">No AI Employees Staffed Yet</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
              Convert your approved organizational hierarchy positions into active, persistent AI agent instances with defined tools and supervisor relationships.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!hasApprovedOrg && onNavigateToOrg && (
              <button
                onClick={onNavigateToOrg}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition"
              >
                Approve Org Hierarchy First
              </button>
            )}
            <button
              onClick={() => setIsProvisionModalOpen(true)}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center gap-2 transition"
            >
              <Sparkles className="w-4 h-4" />
              Staff Organization Roster
            </button>
          </div>
        </div>
      ) : filteredAgents.length === 0 ? (
        <div className="py-16 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl text-xs shadow-sm">
          No employees matched the current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAgents.map((agent) => {
            const isExecutive = agent.role_level === 'EXECUTIVE';
            const isManagerial = agent.role_level === 'MANAGERIAL';
            const LevelIcon = isExecutive ? Crown : isManagerial ? Shield : Cpu;

            return (
              <div
                key={agent.id}
                onClick={() => setSelectedAgentId(agent.id)}
                className="bg-white border border-slate-200 hover:border-blue-400 hover:shadow-md p-5 rounded-2xl cursor-pointer transition-all duration-150 flex flex-col justify-between group space-y-4"
              >
                {/* Card Header: Avatar & Level */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      {agent.avatar_url ? (
                        <img
                          src={agent.avatar_url}
                          alt={agent.name}
                          className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 p-1 object-contain"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center font-bold">
                          <Bot className="w-6 h-6" />
                        </div>
                      )}
                      <span
                        className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-white ${
                          agent.status === 'IDLE'
                            ? 'bg-emerald-500'
                            : agent.status === 'PAUSED'
                            ? 'bg-amber-500'
                            : agent.status === 'TERMINATED'
                            ? 'bg-rose-500'
                            : 'bg-blue-500'
                        }`}
                      />
                    </div>

                    <div>
                      <h4 className="font-bold text-slate-900 text-sm group-hover:text-blue-600 transition leading-snug line-clamp-1">
                        {agent.name}
                      </h4>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 font-semibold">
                          {agent.callsign}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {agent.department_code}
                        </span>
                      </div>
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusBadge(agent.status)}`}>
                    {agent.status}
                  </span>
                </div>

                {/* Role and Level */}
                <div className="space-y-1.5 pt-1 border-t border-slate-100 text-xs">
                  <div className="flex items-center justify-between text-slate-800">
                    <span className="font-semibold truncate max-w-[200px]">{agent.role_title}</span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 font-mono">
                      <LevelIcon className="w-3 h-3 text-blue-600" />
                      {agent.role_level}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Reports to:{' '}
                      <span className="text-slate-800 font-semibold font-mono">
                        {agent.supervisor_name || 'Founder / CEO'}
                      </span>
                    </span>
                    <span className="font-mono text-slate-400">{agent.model_name.split(':')[0]}</span>
                  </div>
                </div>

                {/* Footer link */}
                <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100">
                  <span className="text-slate-400 font-mono text-[10px]">
                    Active: {agent.is_active ? 'Yes' : 'No'}
                  </span>
                  <span className="text-blue-600 font-medium flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Inspect Specifications
                    <ArrowUpRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Agent Detail Modal */}
      <AgentDetailModal
        enterpriseId={enterpriseId}
        agentId={selectedAgentId}
        isOpen={Boolean(selectedAgentId)}
        onClose={() => setSelectedAgentId(null)}
        onAgentUpdated={loadAgents}
        onSelectAgent={(newId) => setSelectedAgentId(newId)}
      />

      {/* Provision Agents Modal */}
      <ProvisionAgentsModal
        isOpen={isProvisionModalOpen}
        onClose={() => setIsProvisionModalOpen(false)}
        onProvision={handleProvision}
        isLoading={isProvisioning}
      />
    </div>
  );
};
