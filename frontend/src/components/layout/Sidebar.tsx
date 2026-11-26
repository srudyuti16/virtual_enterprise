import React, { useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  Network,
  Bot,
  CheckSquare,
  MessageSquare,
  BarChart3,
  ShieldCheck,
  Settings,
  ChevronsUpDown,
  Plus,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { AppRoute } from '../../types/navigation';
import { Enterprise } from '../../types/auth';
import { RealtimeConnectionStatus } from '../../types/realtime';

interface SidebarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  businesses: Enterprise[];
  activeBusiness: Enterprise | null;
  onSelectBusiness: (biz: Enterprise) => void;
  onOpenNewBusiness: () => void;
  pendingApprovalsCount: number;
  realtimeStatus: RealtimeConnectionStatus;
}

interface NavItemConfig {
  id: AppRoute;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  businesses,
  activeBusiness,
  onSelectBusiness,
  onOpenNewBusiness,
  pendingApprovalsCount,
  realtimeStatus,
}) => {
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);

  const navGroups: { title: string; items: NavItemConfig[] }[] = [
    {
      title: 'Workspace',
      items: [
        { id: 'DASHBOARD', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'VIRTUAL_HQ', label: 'Virtual Headquarters', icon: Building2 },
        { id: 'ORGANIZATION', label: 'Organization', icon: Network },
        { id: 'EMPLOYEES', label: 'AI Employees', icon: Bot },
      ],
    },
    {
      title: 'Operations',
      items: [
        { id: 'TASKS', label: 'Projects & Tasks', icon: CheckSquare },
        {
          id: 'APPROVALS',
          label: 'Approvals',
          icon: ShieldCheck,
          badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
        },
        { id: 'COMMUNICATIONS', label: 'Communications', icon: MessageSquare },
      ],
    },
    {
      title: 'Governance',
      items: [
        { id: 'REPORTS', label: 'Reports', icon: BarChart3 },
        { id: 'SETTINGS', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const handleNavClick = (route: AppRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#F9FAFB] border-r border-slate-200/80 select-none">
      {/* Brand Logo & Collapse Button */}
      <div
        className={`h-14 px-3.5 border-b border-slate-200/70 flex items-center ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        {!collapsed ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center shadow-xs shrink-0">
              <svg
                className="w-4 h-4 text-white"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <div className="min-w-0">
              <span className="text-[13px] font-bold text-slate-900 tracking-tight block truncate">
                Virtual Enterprise
              </span>
              <span className="text-[10px] font-medium text-slate-500 block leading-none">
                OS Platform
              </span>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center shadow-xs hover:bg-indigo-700 transition-colors"
          >
            <svg
              className="w-4 h-4 text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </button>
        )}

        {!collapsed && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && (
        <div className="hidden lg:flex justify-center pt-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace / Business Switcher */}
      <div className="px-3 pt-3 pb-2 relative">
        <button
          type="button"
          onClick={() => setWorkspaceMenuOpen((o) => !o)}
          title={activeBusiness ? activeBusiness.name : 'Switch Workspace'}
          className={`w-full flex items-center ${
            collapsed ? 'justify-center px-0 py-2' : 'justify-between px-2.5 py-2'
          } rounded-xl bg-white border border-slate-200/90 hover:border-slate-300 shadow-xs transition-all group`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
              {activeBusiness ? activeBusiness.name.slice(0, 2).toUpperCase() : 'VE'}
            </div>
            {!collapsed && (
              <div className="text-left min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {activeBusiness ? activeBusiness.name : 'Select Business'}
                </div>
                <div className="text-[10px] text-slate-500 font-medium truncate">
                  {activeBusiness ? `${activeBusiness.stage} • ${activeBusiness.industry}` : 'No workspace'}
                </div>
              </div>
            )}
          </div>
          {!collapsed && (
            <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 shrink-0" />
          )}
        </button>

        {workspaceMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setWorkspaceMenuOpen(false)}
            />
            <div
              className={`absolute ${
                collapsed ? 'left-16 top-3' : 'left-3 right-3 top-16'
              } w-64 rounded-xl bg-white border border-slate-200 shadow-popover py-1.5 z-40 animate-scaleUp`}
            >
              <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Workspaces ({businesses.length})
              </div>
              <div className="max-h-56 overflow-y-auto px-1.5 space-y-0.5">
                {businesses.map((b) => {
                  const isCurrent = activeBusiness?.id === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        onSelectBusiness(b);
                        setWorkspaceMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                        isCurrent
                          ? 'bg-indigo-50 text-indigo-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{b.name}</div>
                        <div className="text-[10px] text-slate-400 font-normal truncate">
                          {b.stage}
                        </div>
                      </div>
                      {isCurrent && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                    </button>
                  );
                })}
                {businesses.length === 0 && (
                  <div className="px-2.5 py-2 text-xs text-slate-400">
                    No enterprises created yet
                  </div>
                )}
              </div>
              <div className="border-t border-slate-100 mt-1.5 pt-1.5 px-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceMenuOpen(false);
                    onOpenNewBusiness();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50 flex items-center gap-2 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create New Enterprise
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {navGroups.map((group) => (
          <div key={group.title}>
            {!collapsed && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`group relative w-full flex items-center ${
                      collapsed ? 'justify-center px-0 py-2.5' : 'justify-between px-2.5 py-2'
                    } rounded-xl text-[13px] transition-all duration-150 ${
                      isActive
                        ? 'bg-white text-indigo-700 font-semibold shadow-xs border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50 font-medium border border-transparent'
                    }`}
                  >
                    {/* Left Active Indicator */}
                    {isActive && !collapsed && (
                      <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-indigo-600" />
                    )}

                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                          isActive
                            ? 'text-indigo-600'
                            : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </div>

                    {!collapsed && item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${
                          isActive
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {collapsed && item.badge !== undefined && (
                      <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-[#F9FAFB]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Live Stream Footer */}
      <div className="p-3 border-t border-slate-200/70">
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center' : 'justify-between px-2.5 py-2'
          } rounded-xl bg-white border border-slate-200/80`}
          title={`Realtime Stream: ${realtimeStatus}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0">
              {realtimeStatus === 'CONNECTED' && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  realtimeStatus === 'CONNECTED'
                    ? 'bg-emerald-500'
                    : realtimeStatus === 'RECONNECTING'
                    ? 'bg-amber-500'
                    : 'bg-slate-400'
                }`}
              />
            </span>
            {!collapsed && (
              <span className="text-[11px] font-medium text-slate-600 truncate">
                {realtimeStatus === 'CONNECTED'
                  ? 'Live Telemetry Synced'
                  : realtimeStatus === 'RECONNECTING'
                  ? 'Reconnecting Stream...'
                  : 'Telemetry Standby'}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ease-out sticky top-0 h-screen z-30 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] animate-fadeIn"
            onClick={onCloseMobile}
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10 shadow-2xl animate-slideInRight">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
