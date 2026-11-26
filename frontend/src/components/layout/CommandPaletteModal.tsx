import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  LayoutDashboard,
  Building2,
  Network,
  Bot,
  CheckSquare,
  MessageSquare,
  BarChart3,
  ShieldCheck,
  Settings,
  Plus,
  Sparkles,
  ArrowRight,
  Briefcase,
} from 'lucide-react';
import { AppRoute } from '../../types/navigation';
import { AgentSummary } from '../../types/agent';
import { TaskSummary } from '../../types/task';
import { Enterprise } from '../../types/auth';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenCreateTask: () => void;
  onOpenGenerateAnalysis: () => void;
  onOpenNewBusiness: () => void;
  agents: AgentSummary[];
  tasks: TaskSummary[];
  businesses: Enterprise[];
  onSelectBusiness: (biz: Enterprise) => void;
  onSelectAgent?: (agentId: string) => void;
  onSelectTask?: (taskId: string) => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenCreateTask,
  onOpenGenerateAnalysis,
  onOpenNewBusiness,
  agents,
  tasks,
  businesses,
  onSelectBusiness,
  onSelectAgent,
  onSelectTask,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const allItems: PaletteItem[] = useMemo(() => {
    const items: PaletteItem[] = [
      {
        id: 'nav-dashboard',
        group: 'Navigation',
        label: 'Executive Dashboard',
        sublabel: 'Overview, health, projects, and AI command bar',
        icon: <LayoutDashboard className="w-4 h-4 text-indigo-600" />,
        action: () => onNavigate('DASHBOARD'),
      },
      {
        id: 'nav-hq',
        group: 'Navigation',
        label: 'Virtual Headquarters',
        sublabel: '2D Isometric office campus',
        icon: <Building2 className="w-4 h-4 text-indigo-600" />,
        action: () => onNavigate('VIRTUAL_HQ'),
      },
      {
        id: 'nav-org',
        group: 'Navigation',
        label: 'Organization & Strategic Blueprint',
        sublabel: 'Reporting hierarchy tree and business strategy',
        icon: <Network className="w-4 h-4 text-indigo-600" />,
        action: () => onNavigate('ORGANIZATION'),
      },
      {
        id: 'nav-employees',
        group: 'Navigation',
        label: 'AI Employees & Memory',
        sublabel: 'Manage workforce roster, permissions, and knowledge vault',
        icon: <Bot className="w-4 h-4 text-indigo-600" />,
        action: () => onNavigate('EMPLOYEES'),
      },
      {
        id: 'nav-tasks',
        group: 'Navigation',
        label: 'Projects & Tasks',
        sublabel: 'Kanban execution pipeline and initiatives',
        icon: <CheckSquare className="w-4 h-4 text-indigo-600" />,
        action: () => onNavigate('TASKS'),
      },
      {
        id: 'nav-approvals',
        group: 'Navigation',
        label: 'Approvals Inbox',
        sublabel: 'Pending executive decisions and task reviews',
        icon: <ShieldCheck className="w-4 h-4 text-amber-600" />,
        action: () => onNavigate('APPROVALS'),
      },
      {
        id: 'nav-comms',
        group: 'Navigation',
        label: 'Enterprise Communications',
        sublabel: 'Direct threads and departmental channels',
        icon: <MessageSquare className="w-4 h-4 text-indigo-600" />,
        action: () => onNavigate('COMMUNICATIONS'),
      },
      {
        id: 'nav-reports',
        group: 'Navigation',
        label: 'Analytics & Reports',
        sublabel: 'Performance metrics and downloadable reports',
        icon: <BarChart3 className="w-4 h-4 text-indigo-600" />,
        action: () => onNavigate('REPORTS'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Workspace Settings',
        sublabel: 'Enterprise configuration, founder profile & diagnostics',
        icon: <Settings className="w-4 h-4 text-slate-600" />,
        action: () => onNavigate('SETTINGS'),
      },
      {
        id: 'act-task',
        group: 'Quick Actions',
        label: 'Create New Task',
        sublabel: 'Assign work to an AI employee or project',
        icon: <Plus className="w-4 h-4 text-emerald-600" />,
        action: onOpenCreateTask,
      },
      {
        id: 'act-blueprint',
        group: 'Quick Actions',
        label: 'Synthesize AI Strategic Blueprint',
        sublabel: 'Analyze business model into departments & capabilities',
        icon: <Sparkles className="w-4 h-4 text-violet-600" />,
        action: onOpenGenerateAnalysis,
      },
      {
        id: 'act-business',
        group: 'Quick Actions',
        label: 'Launch New Enterprise',
        sublabel: 'Initialize a new company workspace',
        icon: <Briefcase className="w-4 h-4 text-indigo-600" />,
        action: onOpenNewBusiness,
      },
    ];

    // Add live agents
    agents.slice(0, 12).forEach((ag) => {
      items.push({
        id: `agent-${ag.id}`,
        group: 'AI Employees',
        label: `${ag.name} (${ag.callsign})`,
        sublabel: `${ag.role_title} • ${ag.department_code}`,
        icon: <Bot className="w-4 h-4 text-slate-500" />,
        action: () => {
          onNavigate('EMPLOYEES');
          onSelectAgent?.(ag.id);
        },
      });
    });

    // Add live tasks
    tasks.slice(0, 12).forEach((t) => {
      items.push({
        id: `task-${t.id}`,
        group: 'Tasks',
        label: t.title,
        sublabel: `${t.status} • Priority: ${t.priority}`,
        icon: <CheckSquare className="w-4 h-4 text-slate-500" />,
        action: () => {
          onNavigate('TASKS');
          onSelectTask?.(t.id);
        },
      });
    });

    // Add workspaces
    businesses.forEach((b) => {
      items.push({
        id: `biz-${b.id}`,
        group: 'Switch Workspace',
        label: b.name,
        sublabel: `${b.stage} • ${b.industry}`,
        icon: <Briefcase className="w-4 h-4 text-slate-500" />,
        action: () => onSelectBusiness(b),
      });
    });

    return items;
  }, [
    agents,
    tasks,
    businesses,
    onNavigate,
    onOpenCreateTask,
    onOpenGenerateAnalysis,
    onOpenNewBusiness,
    onSelectBusiness,
    onSelectAgent,
    onSelectTask,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 12);
    return allItems.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        (i.sublabel && i.sublabel.toLowerCase().includes(q)) ||
        i.group.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-900/35 backdrop-blur-[2px] animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-modal overflow-hidden animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200/80 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search pages, AI employees, tasks, or quick commands..."
            className="flex-1 text-sm text-slate-900 placeholder-slate-400 bg-transparent focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-slate-500 bg-slate-100 border border-slate-200 rounded">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto py-2 px-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No matching pages, agents, or actions found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-indigo-50/90 text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 shadow-xs">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {item.label}
                      </div>
                      {item.sublabel && (
                        <div className="text-[11px] text-slate-500 truncate">{item.sublabel}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                      {item.group}
                    </span>
                    {isSelected && <ArrowRight className="w-3.5 h-3.5 text-indigo-600" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>Use ↑ ↓ to navigate, Enter to select</span>
          <span className="font-mono">Virtual Enterprise OS</span>
        </div>
      </div>
    </div>
  );
};
