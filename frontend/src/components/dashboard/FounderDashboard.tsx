import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../stores/useAuthStore';
import { BusinessCreationWizard } from './BusinessCreationWizard';
import { BusinessSettingsModal } from './BusinessSettingsModal';
import { ProfileModal } from './ProfileModal';
import { GenerateAnalysisModal } from '../intelligence/GenerateAnalysisModal';
import { BlueprintViewer } from '../intelligence/BlueprintViewer';
import { OrgHierarchyViewer } from '../organization/OrgHierarchyViewer';
import { AgentDirectory } from '../agents/AgentDirectory';
import { KanbanBoard } from '../tasks/KanbanBoard';
import { EnterpriseChat } from '../communication/EnterpriseChat';
import { AgentMemoryViewer } from '../memory/AgentMemoryViewer';
import { CEOCommandCenter } from '../commandCenter/CEOCommandCenter';
import { VirtualHQViewer } from '../virtualHQ/VirtualHQViewer';
import { HealthStatus } from '../HealthStatus';
import { BusinessAnalysis } from '../../types/intelligence';
import { intelligenceApi } from '../../api/intelligenceApi';
import {
  Briefcase,
  Plus,
  ChevronDown,
  User,
  LogOut,
  Settings,
  Sparkles,
  BrainCircuit,
  Network,
  Bot,
  CheckSquare,
  MessageSquare,
  Brain,
  Cpu,
  Building2,
} from 'lucide-react';

export const FounderDashboard: React.FC = () => {
  const { user, businesses, activeBusiness, setActiveBusiness, logout } = useAuthStore();

  const [activeTab, setActiveTab] = useState<
    'OVERVIEW' | 'VIRTUAL_HQ' | 'INTELLIGENCE' | 'ORGANIZATION' | 'AGENTS' | 'TASKS' | 'COMMUNICATION' | 'MEMORY'
  >('OVERVIEW');
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isBizMenuOpen, setIsBizMenuOpen] = useState(false);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);

  // Business Intelligence State
  const [analyses, setAnalyses] = useState<BusinessAnalysis[]>([]);
  const [activeAnalysis, setActiveAnalysis] = useState<BusinessAnalysis | null>(null);
  const [isLoadingAnalyses, setIsLoadingAnalyses] = useState(false);

  const fetchAnalyses = useCallback(async () => {
    if (!activeBusiness) {
      setAnalyses([]);
      setActiveAnalysis(null);
      return;
    }
    setIsLoadingAnalyses(true);
    try {
      const list = await intelligenceApi.listAnalyses(activeBusiness.id);
      setAnalyses(list);
      // Select the first approved or latest analysis by default
      const approved = list.find((a) => a.status === 'APPROVED');
      setActiveAnalysis(approved || list[0] || null);
    } catch (err) {
      console.error('Failed to load enterprise analyses:', err);
    } finally {
      setIsLoadingAnalyses(false);
    }
  }, [activeBusiness]);

  useEffect(() => {
    fetchAnalyses();
  }, [fetchAnalyses]);

  const handleAnalysisCreatedOrUpdated = (updated: BusinessAnalysis) => {
    setAnalyses((prev) => {
      const exists = prev.some((a) => a.id === updated.id);
      const next = exists ? prev.map((a) => (a.id === updated.id ? updated : a)) : [updated, ...prev];
      return next.sort((a, b) => b.version - a.version);
    });
    setActiveAnalysis(updated);
  };

  const getStageBadgeColor = (stage: string) => {
    switch (stage) {
      case 'IDEATION':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'MVP':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'EARLY_STAGE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'GROWTH':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'SCALE':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* Top Founder Navigation Bar */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur-md sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-white shadow-md shadow-blue-500/20">
                VE
              </div>
              <span className="font-bold text-sm tracking-tight hidden sm:inline text-slate-900">
                Virtual Enterprise OS
              </span>
            </div>

            {/* Business Switcher Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsBizMenuOpen(!isBizMenuOpen)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-slate-400 text-xs font-semibold text-slate-800 transition-all shadow-sm"
              >
                <Briefcase className="w-3.5 h-3.5 text-blue-600" />
                <span className="max-w-[140px] truncate">
                  {activeBusiness ? activeBusiness.name : 'No Business Selected'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {isBizMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setIsBizMenuOpen(false)} />
                  <div className="absolute left-0 mt-2 w-64 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-20 animate-fadeIn">
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Your Businesses ({businesses.length})
                    </div>
                    <div className="max-h-60 overflow-y-auto">
                      {businesses.map((b) => (
                        <button
                          key={b.id}
                          onClick={() => {
                            setActiveBusiness(b);
                            setIsBizMenuOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition-colors ${
                            activeBusiness?.id === b.id ? 'text-blue-700 font-bold bg-blue-50' : 'text-slate-700'
                          }`}
                        >
                          <span className="truncate">{b.name}</span>
                          <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                            {b.stage}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="border-t border-slate-100 mt-1 pt-1">
                      <button
                        onClick={() => {
                          setIsBizMenuOpen(false);
                          setIsWizardOpen(true);
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs text-blue-600 hover:bg-blue-50 flex items-center gap-1.5 font-semibold transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Create New Business...
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Header Navigation Actions */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsWizardOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              New Business
            </button>

            {/* Profile Button */}
            <button
              onClick={() => setIsProfileOpen(true)}
              className="flex items-center gap-2 p-1.5 sm:px-3 sm:py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs text-slate-800 transition-all"
              title="Founder Profile"
            >
              <div className="w-6 h-6 rounded-full bg-blue-600/10 border border-blue-500/20 flex items-center justify-center text-blue-600 font-bold text-xs">
                {user?.full_name ? user.full_name.charAt(0).toUpperCase() : <User className="w-3 h-3" />}
              </div>
              <span className="hidden md:inline font-semibold">{user?.full_name}</span>
            </button>

            {/* Logout Button */}
            <button
              onClick={logout}
              className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-slate-100 transition-all"
              title="Log out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {!activeBusiness ? (
          /* Empty State: No Businesses Yet */
          <div className="text-center py-16 px-4 bg-white border border-slate-200 rounded-2xl shadow-sm max-w-xl mx-auto space-y-5 animate-fadeIn">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 shadow-sm">
              <Briefcase className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Welcome, {user?.full_name}</h2>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                You haven't initialized a virtual enterprise yet. Create your first business to staff departments with autonomous AI agents.
              </p>
            </div>
            <button
              onClick={() => setIsWizardOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-md shadow-blue-500/20 transition-all"
            >
              <Plus className="w-4 h-4" />
              Launch Your First Business
            </button>
          </div>
        ) : (
          /* Active Business View */
          <div className="space-y-6 animate-fadeIn">
            {/* Business Header Banner */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5 mb-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStageBadgeColor(
                        activeBusiness.stage
                      )}`}
                    >
                      Stage: {activeBusiness.stage}
                    </span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                      {activeBusiness.industry}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">slug: {activeBusiness.slug}</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                    {activeBusiness.name}
                  </h1>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => setIsGenerateModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-all"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Business Intelligence
                  </button>

                  <button
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Settings
                  </button>
                </div>
              </div>

              {/* Description & Mission */}
              <div className="mt-5 space-y-3">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {activeBusiness.description || 'No business description provided yet.'}
                </p>
                {activeBusiness.mission_statement && (
                  <div className="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 text-blue-900 text-xs italic flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-blue-600 flex-shrink-0" />
                    <span>&ldquo;{activeBusiness.mission_statement}&rdquo;</span>
                  </div>
                )}
              </div>
            </div>

            {/* Dashboard Tabs */}
            <div className="flex border-b border-slate-200 gap-4 overflow-x-auto pb-px">
              <button
                onClick={() => setActiveTab('OVERVIEW')}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${
                  activeTab === 'OVERVIEW'
                    ? 'border-blue-600 text-blue-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Cpu className="w-4 h-4" />
                CEO Command Center
              </button>
              <button
                onClick={() => setActiveTab('VIRTUAL_HQ')}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${
                  activeTab === 'VIRTUAL_HQ'
                    ? 'border-blue-600 text-blue-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-4 h-4" />
                Virtual HQ
              </button>
              <button
                onClick={() => setActiveTab('INTELLIGENCE')}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${
                  activeTab === 'INTELLIGENCE'
                    ? 'border-blue-600 text-blue-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <BrainCircuit className="w-4 h-4" />
                Strategic AI Blueprint ({analyses.length})
              </button>
              <button
                onClick={() => setActiveTab('ORGANIZATION')}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${
                  activeTab === 'ORGANIZATION'
                    ? 'border-blue-600 text-blue-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Network className="w-4 h-4" />
                Organizational Hierarchy
              </button>
              <button
                onClick={() => setActiveTab('AGENTS')}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${
                  activeTab === 'AGENTS'
                    ? 'border-blue-600 text-blue-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Bot className="w-4 h-4" />
                AI Employees
              </button>
              <button
                onClick={() => setActiveTab('TASKS')}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${
                  activeTab === 'TASKS'
                    ? 'border-blue-600 text-blue-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <CheckSquare className="w-4 h-4" />
                Projects & Tasks
              </button>
              <button
                onClick={() => setActiveTab('COMMUNICATION')}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${
                  activeTab === 'COMMUNICATION'
                    ? 'border-blue-600 text-blue-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                Enterprise Comms
              </button>
              <button
                onClick={() => setActiveTab('MEMORY')}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${
                  activeTab === 'MEMORY'
                    ? 'border-blue-600 text-blue-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Brain className="w-4 h-4" />
                Agent Memory
              </button>
            </div>

            {/* Tab 1: CEO Executive Command Center */}
            {activeTab === 'OVERVIEW' && (
              <div className="animate-fadeIn">
                <CEOCommandCenter
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                />
              </div>
            )}

            {/* Tab 2: 2D Isometric Virtual Headquarters */}
            {activeTab === 'VIRTUAL_HQ' && (
              <div className="animate-fadeIn space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          SPATIAL VIRTUAL HEADQUARTERS
                        </span>
                      </div>
                      <h2 className="text-lg font-black text-slate-900 tracking-tight">2D Isometric Office Campus</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Interactive physical representation of departments, meeting rooms, workstations, and live agent positions.
                      </p>
                    </div>
                  </div>
                </div>
                <VirtualHQViewer
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                />
              </div>
            )}

            {/* Tab 3: Strategic AI Blueprint Viewer */}
            {activeTab === 'INTELLIGENCE' && (
              <div className="animate-fadeIn space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                      <BrainCircuit className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          STRATEGIC BLUEPRINT & ANALYSIS
                        </span>
                      </div>
                      <h2 className="text-lg font-black text-slate-900 tracking-tight">Enterprise Strategy & Scaffolding</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        AI-synthesized organizational structures, market differentiation, unit economics, and operational milestones.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setIsGenerateModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-all self-start sm:self-auto"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate New Analysis
                  </button>
                </div>
                {isLoadingAnalyses ? (
                  <div className="py-16 text-center text-slate-500 text-xs">
                    Loading Business Intelligence blueprints...
                  </div>
                ) : (
                  <BlueprintViewer
                    enterpriseId={activeBusiness.id}
                    analyses={analyses}
                    activeAnalysis={activeAnalysis}
                    onSelectAnalysis={(a) => setActiveAnalysis(a)}
                    onAnalysisUpdated={handleAnalysisCreatedOrUpdated}
                    onOpenGenerateModal={() => setIsGenerateModalOpen(true)}
                  />
                )}
              </div>
            )}

            {/* Tab 4: Dynamic Organization Architecture */}
            {activeTab === 'ORGANIZATION' && (
              <div className="animate-fadeIn space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                      <Network className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          ORGANIZATIONAL ARCHITECTURE
                        </span>
                      </div>
                      <h2 className="text-lg font-black text-slate-900 tracking-tight">Reporting Hierarchy & Role Governance</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Supervisory chains of command, managerial delegation nodes, and department-level permission boundaries.
                      </p>
                    </div>
                  </div>
                </div>
                <OrgHierarchyViewer
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                  enterpriseStage={activeBusiness.stage}
                  hasBlueprint={analyses.length > 0}
                  onNavigateToBlueprint={() => setActiveTab('INTELLIGENCE')}
                />
              </div>
            )}

            {/* Tab 5: AI Employees & Agent Directory */}
            {activeTab === 'AGENTS' && (
              <div className="animate-fadeIn space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                      <Bot className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          HUMAN CAPITAL & AUTONOMOUS AGENTS
                        </span>
                      </div>
                      <h2 className="text-lg font-black text-slate-900 tracking-tight">AI Employee Directory</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Persistent AI worker instances, runtime instruction prompt configurations, permissions, and tool privileges.
                      </p>
                    </div>
                  </div>
                </div>
                <AgentDirectory
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                  hasApprovedOrg={true}
                  onNavigateToOrg={() => setActiveTab('ORGANIZATION')}
                />
              </div>
            )}

            {/* Tab 6: Projects & Tasks Management */}
            {activeTab === 'TASKS' && (
              <div className="animate-fadeIn space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                      <CheckSquare className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          TASK GOVERNANCE & EXECUTION
                        </span>
                      </div>
                      <h2 className="text-lg font-black text-slate-900 tracking-tight">Projects & Kanban Workflow</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Dependency satisfaction, deliverable review chains, deadline enforcement, and agent assignments.
                      </p>
                    </div>
                  </div>
                </div>
                <KanbanBoard enterpriseId={activeBusiness.id} />
              </div>
            )}

            {/* Tab 7: Enterprise Communication & Channels */}
            {activeTab === 'COMMUNICATION' && (
              <div className="animate-fadeIn space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          COLLABORATION & COMMS
                        </span>
                      </div>
                      <h2 className="text-lg font-black text-slate-900 tracking-tight">Enterprise Messaging System</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Founder-to-Agent executive directives, departmental channels, and inter-agent collaboration history.
                      </p>
                    </div>
                  </div>
                </div>
                <EnterpriseChat
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                />
              </div>
            )}

            {/* Tab 8: Persistent Agent Memory */}
            {activeTab === 'MEMORY' && (
              <div className="animate-fadeIn space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                      <Brain className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          COGNITIVE REPOSITORY
                        </span>
                      </div>
                      <h2 className="text-lg font-black text-slate-900 tracking-tight">Persistent Agent Memory</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Working, episodic, and semantic knowledge retrieval with enterprise isolation and role-based clearance.
                      </p>
                    </div>
                  </div>
                </div>
                <AgentMemoryViewer
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                />
              </div>
            )}
          </div>
        )}

        {/* Phase 1 Real-time System Telemetry Probe */}
        <HealthStatus />
      </main>

      {/* Modals */}
      <BusinessCreationWizard isOpen={isWizardOpen} onClose={() => setIsWizardOpen(false)} />
      <BusinessSettingsModal
        business={activeBusiness}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
      {activeBusiness && (
        <GenerateAnalysisModal
          enterpriseId={activeBusiness.id}
          defaultDescription={activeBusiness.description || ''}
          isOpen={isGenerateModalOpen}
          onClose={() => setIsGenerateModalOpen(false)}
          onSuccess={handleAnalysisCreatedOrUpdated}
        />
      )}
    </div>
  );
};
