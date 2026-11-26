import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../stores/useAuthStore';
import { BusinessCreationWizard } from './BusinessCreationWizard';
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
import { ApprovalsView } from '../approvals/ApprovalsView';
import { ReportsView } from '../reports/ReportsView';
import { SettingsView } from '../settings/SettingsView';
import { CreateTaskModal } from '../tasks/CreateTaskModal';
import { TaskDetailModal } from '../tasks/TaskDetailModal';
import { AppShell } from '../layout/AppShell';
import { EmptyState, Tabs } from '../ui';
import { AppRoute } from '../../types/navigation';
import { BusinessAnalysis } from '../../types/intelligence';
import { AgentSummary } from '../../types/agent';
import { Project, TaskSummary } from '../../types/task';
import { PendingApprovalItem } from '../../types/commandCenter';
import { intelligenceApi } from '../../api/intelligenceApi';
import { agentApi } from '../../api/agentApi';
import { taskApi } from '../../api/taskApi';
import { commandCenterApi } from '../../api/commandCenterApi';
import { useEnterpriseRealtime } from '../../realtime/useEnterpriseRealtime';
import {
  Briefcase,
  Plus,
  Network,
  BrainCircuit,
  Bot,
  Brain,
} from 'lucide-react';

export const FounderDashboard: React.FC = () => {
  const { user, businesses, activeBusiness, setActiveBusiness, logout } = useAuthStore();

  const [activeRoute, setActiveRoute] = useState<AppRoute>('DASHBOARD');
  const [orgSubTab, setOrgSubTab] = useState<'HIERARCHY' | 'BLUEPRINT'>('HIERARCHY');
  const [employeeSubTab, setEmployeeSubTab] = useState<'DIRECTORY' | 'MEMORY'>('DIRECTORY');

  // Deep-link states across views & modals
  const [focusedAgentId, setFocusedAgentId] = useState<string | null>(null);
  const [focusedChatAgentId, setFocusedChatAgentId] = useState<string | null>(null);
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);

  // Global Modals
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);

  // Shared Enterprise Context State (for Command Palette, KPI badges, Quick Task creation)
  const [analyses, setAnalyses] = useState<BusinessAnalysis[]>([]);
  const [activeAnalysis, setActiveAnalysis] = useState<BusinessAnalysis | null>(null);
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [tasks, setTasks] = useState<TaskSummary[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApprovalItem[]>([]);

  const { status: realtimeStatus } = useEnterpriseRealtime(activeBusiness?.id);

  const fetchSharedWorkspaceData = useCallback(async () => {
    if (!activeBusiness) {
      setAnalyses([]);
      setActiveAnalysis(null);
      setAgents([]);
      setTasks([]);
      setProjects([]);
      setPendingApprovals([]);
      return;
    }

    try {
      const [analysisList, agentList, taskList, projectList, approvalList] = await Promise.all([
        intelligenceApi.listAnalyses(activeBusiness.id).catch(() => [] as BusinessAnalysis[]),
        agentApi.listAgents(activeBusiness.id).catch(() => [] as AgentSummary[]),
        taskApi.listTasks(activeBusiness.id).catch(() => [] as TaskSummary[]),
        taskApi.listProjects(activeBusiness.id).catch(() => [] as Project[]),
        commandCenterApi.getApprovals(activeBusiness.id).catch(() => [] as PendingApprovalItem[]),
      ]);

      setAnalyses(analysisList);
      const approved = analysisList.find((a) => a.status === 'APPROVED');
      setActiveAnalysis(approved || analysisList[0] || null);
      setAgents(agentList);
      setTasks(taskList);
      setProjects(projectList);
      setPendingApprovals(approvalList);
    } catch (err) {
      console.error('Failed to synchronize enterprise context:', err);
    }
  }, [activeBusiness]);

  useEffect(() => {
    fetchSharedWorkspaceData();
  }, [fetchSharedWorkspaceData]);

  const handleAnalysisCreatedOrUpdated = (updated: BusinessAnalysis) => {
    setAnalyses((prev) => {
      const exists = prev.some((a) => a.id === updated.id);
      const next = exists ? prev.map((a) => (a.id === updated.id ? updated : a)) : [updated, ...prev];
      return next.sort((a, b) => b.version - a.version);
    });
    setActiveAnalysis(updated);
    setActiveRoute('ORGANIZATION');
    setOrgSubTab('BLUEPRINT');
  };

  const handleNavigateToAgentChat = (agentId: string) => {
    setFocusedChatAgentId(agentId);
    setActiveRoute('COMMUNICATIONS');
  };

  return (
    <AppShell
      activeRoute={activeRoute}
      onNavigate={setActiveRoute}
      businesses={businesses}
      activeBusiness={activeBusiness}
      user={user}
      pendingApprovals={pendingApprovals}
      realtimeStatus={realtimeStatus}
      agents={agents}
      tasks={tasks}
      onSelectBusiness={setActiveBusiness}
      onOpenNewBusiness={() => setIsWizardOpen(true)}
      onOpenCreateTask={() => setIsCreateTaskModalOpen(true)}
      onOpenGenerateAnalysis={() => setIsGenerateModalOpen(true)}
      onOpenProfile={() => setIsProfileOpen(true)}
      onLogout={logout}
      onSelectAgent={(id) => {
        setEmployeeSubTab('DIRECTORY');
        setFocusedAgentId(id);
      }}
      onSelectTask={(id) => setFocusedTaskId(id)}
    >
      {!activeBusiness ? (
        <div className="max-w-xl mx-auto py-16">
          <EmptyState
            icon={<Briefcase className="w-7 h-7" />}
            title={`Welcome to Virtual Enterprise OS, ${user?.full_name?.split(' ')[0] || 'Founder'}`}
            description="Create your first virtual enterprise to synthesize organizational hierarchies, staff autonomous AI employees, and orchestrate real deliverables."
            primaryAction={{
              label: 'Create Your First Company',
              icon: <Plus className="w-4 h-4" />,
              onClick: () => setIsWizardOpen(true),
            }}
          />
        </div>
      ) : (
        <>
          {activeRoute === 'DASHBOARD' && (
            <CEOCommandCenter
              enterpriseId={activeBusiness.id}
              enterpriseName={activeBusiness.name}
              userFullName={user?.full_name}
              agents={agents}
              tasks={tasks}
              onOpenCreateTask={() => setIsCreateTaskModalOpen(true)}
              onNavigate={setActiveRoute}
              onInspectTask={(taskId) => setFocusedTaskId(taskId)}
              onDataMutated={fetchSharedWorkspaceData}
            />
          )}

          {activeRoute === 'VIRTUAL_HQ' && (
            <VirtualHQViewer
              enterpriseId={activeBusiness.id}
              enterpriseName={activeBusiness.name}
              onOpenTaskModal={(taskId) => setFocusedTaskId(taskId)}
              onSendMessageToAgent={(agentId) => handleNavigateToAgentChat(agentId)}
            />
          )}

          {activeRoute === 'ORGANIZATION' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                    Organization & Strategy
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Design supervisory reporting lines and inspect AI-synthesized enterprise strategy.
                  </p>
                </div>

                <Tabs
                  value={orgSubTab}
                  onChange={setOrgSubTab}
                  options={[
                    {
                      id: 'HIERARCHY',
                      label: 'Org Chart',
                      icon: <Network className="w-3.5 h-3.5" />,
                    },
                    {
                      id: 'BLUEPRINT',
                      label: 'AI Blueprint',
                      badge: analyses.length,
                      icon: <BrainCircuit className="w-3.5 h-3.5" />,
                    },
                  ]}
                />
              </div>

              {orgSubTab === 'HIERARCHY' ? (
                <OrgHierarchyViewer
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                  enterpriseStage={activeBusiness.stage}
                  hasBlueprint={analyses.length > 0}
                  onNavigateToBlueprint={() => setOrgSubTab('BLUEPRINT')}
                />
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

          {activeRoute === 'EMPLOYEES' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <Tabs
                  value={employeeSubTab}
                  onChange={setEmployeeSubTab}
                  options={[
                    {
                      id: 'DIRECTORY',
                      label: 'Employee Roster',
                      badge: agents.length,
                      icon: <Bot className="w-3.5 h-3.5" />,
                    },
                    {
                      id: 'MEMORY',
                      label: 'Cognitive Memory',
                      icon: <Brain className="w-3.5 h-3.5" />,
                    },
                  ]}
                />
              </div>

              {employeeSubTab === 'DIRECTORY' ? (
                <AgentDirectory
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                  hasApprovedOrg={true}
                  onNavigateToOrg={() => setActiveRoute('ORGANIZATION')}
                  onMessageAgent={(agentId) => handleNavigateToAgentChat(agentId)}
                  initialSelectedAgentId={focusedAgentId}
                />
              ) : (
                <AgentMemoryViewer
                  enterpriseId={activeBusiness.id}
                  enterpriseName={activeBusiness.name}
                />
              )}
            </div>
          )}

          {activeRoute === 'TASKS' && (
            <KanbanBoard
              enterpriseId={activeBusiness.id}
              onTasksUpdated={fetchSharedWorkspaceData}
            />
          )}

          {activeRoute === 'APPROVALS' && (
            <ApprovalsView
              enterpriseId={activeBusiness.id}
              onInspectTask={(taskId) => setFocusedTaskId(taskId)}
              onApprovalsUpdated={fetchSharedWorkspaceData}
            />
          )}

          {activeRoute === 'COMMUNICATIONS' && (
            <EnterpriseChat
              enterpriseId={activeBusiness.id}
              enterpriseName={activeBusiness.name}
              initialTargetAgentId={focusedChatAgentId}
            />
          )}

          {activeRoute === 'REPORTS' && (
            <ReportsView
              enterpriseId={activeBusiness.id}
              enterpriseName={activeBusiness.name}
            />
          )}

          {activeRoute === 'SETTINGS' && <SettingsView business={activeBusiness} />}
        </>
      )}

      {/* Global Modals */}
      <BusinessCreationWizard isOpen={isWizardOpen} onClose={() => setIsWizardOpen(false)} />
      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />

      {activeBusiness && (
        <>
          <GenerateAnalysisModal
            enterpriseId={activeBusiness.id}
            defaultDescription={activeBusiness.description || ''}
            isOpen={isGenerateModalOpen}
            onClose={() => setIsGenerateModalOpen(false)}
            onSuccess={handleAnalysisCreatedOrUpdated}
          />

          <CreateTaskModal
            enterpriseId={activeBusiness.id}
            isOpen={isCreateTaskModalOpen}
            onClose={() => setIsCreateTaskModalOpen(false)}
            projects={projects}
            agents={agents}
            existingTasks={tasks}
            onTaskCreated={fetchSharedWorkspaceData}
          />

          <TaskDetailModal
            enterpriseId={activeBusiness.id}
            taskId={focusedTaskId}
            isOpen={Boolean(focusedTaskId)}
            onClose={() => setFocusedTaskId(null)}
            onTaskUpdated={fetchSharedWorkspaceData}
            availableTasks={tasks}
            agents={agents}
          />
        </>
      )}
    </AppShell>
  );
};
