import React, { useState } from 'react';
import {
  Menu,
  Search,
  Bell,
  Plus,
  ChevronRight,
  User as UserIcon,
  Settings,
  LogOut,
  Terminal,
  CheckSquare,
  Sparkles,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { APP_ROUTES, AppRoute } from '../../types/navigation';
import { Enterprise, User } from '../../types/auth';
import { PendingApprovalItem } from '../../types/commandCenter';
import { Button } from '../ui';

interface TopbarProps {
  activeRoute: AppRoute;
  activeBusiness: Enterprise | null;
  user: User | null;
  pendingApprovals: PendingApprovalItem[];
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenCreateTask: () => void;
  onOpenGenerateAnalysis: () => void;
  onOpenNewBusiness: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  activeRoute,
  activeBusiness,
  user,
  pendingApprovals,
  onOpenMobileMenu,
  onOpenCommandPalette,
  onNavigate,
  onOpenCreateTask,
  onOpenGenerateAnalysis,
  onOpenNewBusiness,
  onOpenProfile,
  onLogout,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickActionOpen, setQuickActionOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const routeMeta = APP_ROUTES[activeRoute];

  return (
    <header className="h-14 sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-3">
      {/* Left: Mobile Trigger + Breadcrumb + Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav className="flex items-center gap-1.5 text-xs min-w-0" aria-label="Breadcrumb">
          {activeBusiness && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('DASHBOARD')}
                className="text-slate-500 hover:text-slate-900 font-medium truncate max-w-[140px] sm:max-w-[200px] transition-colors hidden sm:inline"
              >
                {activeBusiness.name}
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0 hidden sm:inline" />
            </>
          )}
          <span className="font-semibold text-slate-900 truncate">{routeMeta.title}</span>
          {activeBusiness && (
            <span className="hidden md:inline-flex items-center px-2 py-0.5 ml-1.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/80">
              {activeBusiness.stage}
            </span>
          )}
        </nav>
      </div>

      {/* Right: Search / Command Palette, Quick Action, Bell, Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Search / Command Palette Trigger */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden md:flex items-center justify-between gap-6 px-3 py-1.5 w-60 lg:w-72 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/90 text-xs text-slate-500 transition-all shadow-xs"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">Search or jump to...</span>
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500 bg-white border border-slate-200 rounded-md shadow-xs">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="md:hidden p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80"
          title="Search & Commands (⌘K)"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Quick Action Dropdown Button */}
        {activeBusiness && (
          <div className="relative">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setQuickActionOpen((o) => !o)}
            >
              <span className="hidden sm:inline">Quick Action</span>
            </Button>

            {quickActionOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setQuickActionOpen(false)} />
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-popover py-1.5 z-40 animate-scaleUp">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Workspace Actions
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionOpen(false);
                      onOpenCreateTask();
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-700 flex items-center gap-2.5 transition-colors"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                    Create New Task
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionOpen(false);
                      onNavigate('DASHBOARD');
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-700 flex items-center gap-2.5 transition-colors"
                  >
                    <Terminal className="w-3.5 h-3.5 text-indigo-600" />
                    Command AI Bar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionOpen(false);
                      onOpenGenerateAnalysis();
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-700 flex items-center gap-2.5 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                    Synthesize AI Blueprint
                  </button>
                  <div className="border-t border-slate-100 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionOpen(false);
                      onOpenNewBusiness();
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-slate-500" />
                    New Enterprise...
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            className="relative p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 transition-colors"
            title="Notifications & Pending Approvals"
          >
            <Bell className="w-4 h-4" />
            {pendingApprovals.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
            )}
          </button>

          {notifOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
              <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-slate-200 shadow-popover overflow-hidden z-40 animate-scaleUp">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                  <span className="text-xs font-bold text-slate-900">Notifications</span>
                  <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                    {pendingApprovals.length} pending
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {pendingApprovals.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      All caught up. No pending approvals right now.
                    </div>
                  ) : (
                    pendingApprovals.slice(0, 5).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onNavigate('APPROVALS');
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-2.5"
                      >
                        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            Requested by {item.requested_by}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(item.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigate('APPROVALS');
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    Open Approvals Inbox →
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 transition-all shadow-xs"
            title="Founder Profile"
          >
            <div className="w-6 h-6 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-[11px] flex items-center justify-center">
              {user?.full_name ? user.full_name.charAt(0).toUpperCase() : 'F'}
            </div>
            <span className="hidden sm:inline text-xs font-semibold text-slate-700 max-w-[110px] truncate">
              {user?.full_name || 'Founder'}
            </span>
          </button>

          {profileOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setProfileOpen(false)} />
              <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-popover py-1.5 z-40 animate-scaleUp">
                <div className="px-3.5 py-2 border-b border-slate-100">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {user?.full_name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenProfile();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                >
                  <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                  Profile & Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('SETTINGS');
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" />
                  Workspace Settings
                </button>
                <div className="border-t border-slate-100 my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onLogout();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
