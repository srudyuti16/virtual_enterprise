import React, { useState, useEffect } from 'react';
import { AppRoute } from '../../types/navigation';
import { Enterprise, User } from '../../types/auth';
import { PendingApprovalItem } from '../../types/commandCenter';
import { AgentSummary } from '../../types/agent';
import { TaskSummary } from '../../types/task';
import { RealtimeConnectionStatus } from '../../types/realtime';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { CommandPaletteModal } from './CommandPaletteModal';

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  businesses: Enterprise[];
  activeBusiness: Enterprise | null;
  user: User | null;
  pendingApprovals: PendingApprovalItem[];
  realtimeStatus: RealtimeConnectionStatus;
  agents: AgentSummary[];
  tasks: TaskSummary[];
  onSelectBusiness: (biz: Enterprise) => void;
  onOpenNewBusiness: () => void;
  onOpenCreateTask: () => void;
  onOpenGenerateAnalysis: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  onSelectAgent?: (agentId: string) => void;
  onSelectTask?: (taskId: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  businesses,
  activeBusiness,
  user,
  pendingApprovals,
  realtimeStatus,
  agents,
  tasks,
  onSelectBusiness,
  onOpenNewBusiness,
  onOpenCreateTask,
  onOpenGenerateAnalysis,
  onOpenProfile,
  onLogout,
  onSelectAgent,
  onSelectTask,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Global Cmd+K / Ctrl+K listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        businesses={businesses}
        activeBusiness={activeBusiness}
        onSelectBusiness={onSelectBusiness}
        onOpenNewBusiness={onOpenNewBusiness}
        pendingApprovalsCount={pendingApprovals.length}
        realtimeStatus={realtimeStatus}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          activeRoute={activeRoute}
          activeBusiness={activeBusiness}
          user={user}
          pendingApprovals={pendingApprovals}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onNavigate={onNavigate}
          onOpenCreateTask={onOpenCreateTask}
          onOpenGenerateAnalysis={onOpenGenerateAnalysis}
          onOpenNewBusiness={onOpenNewBusiness}
          onOpenProfile={onOpenProfile}
          onLogout={onLogout}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>

      <CommandPaletteModal
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={onNavigate}
        onOpenCreateTask={onOpenCreateTask}
        onOpenGenerateAnalysis={onOpenGenerateAnalysis}
        onOpenNewBusiness={onOpenNewBusiness}
        agents={agents}
        tasks={tasks}
        businesses={businesses}
        onSelectBusiness={onSelectBusiness}
        onSelectAgent={onSelectAgent}
        onSelectTask={onSelectTask}
      />
    </div>
  );
};
