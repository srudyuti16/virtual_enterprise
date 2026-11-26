import React, { memo } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { Crown, Shield, Cpu, Layers, ChevronDown, ChevronRight } from 'lucide-react';
import { OrgRole } from '../../types/organization';
import { Avatar, Badge } from '../ui';
import { getDepartmentAccent } from '../../utils/status';

export interface OrgRoleNodeData extends OrgRole {
  department_name?: string;
  childCount?: number;
  isCollapsed?: boolean;
  onToggleCollapse?: (roleId: string) => void;
}

export const OrgRoleNode: React.FC<NodeProps<OrgRoleNodeData>> = memo(
  ({ data, selected }) => {
    const isExecutive = data.level === 'EXECUTIVE';
    const isManagerial = data.level === 'MANAGERIAL';

    const deptAccent = getDepartmentAccent(data.department_code);

    let LevelIcon = Cpu;
    let roleKindLabel = 'Specialist';

    if (isExecutive) {
      LevelIcon = Crown;
      roleKindLabel = 'Executive';
    } else if (isManagerial) {
      LevelIcon = Shield;
      roleKindLabel = 'Manager';
    }

    const childCount = data.childCount ?? 0;

    return (
      <div
        className={`group w-72 rounded-2xl bg-white border transition-all duration-150 overflow-hidden shadow-card hover:shadow-card-hover hover:-translate-y-0.5 ${
          selected
            ? 'border-indigo-600 ring-2 ring-indigo-500/20 shadow-card-hover'
            : 'border-slate-200/90 hover:border-slate-300'
        }`}
      >
        <Handle
          type="target"
          position={Position.Top}
          className="!w-2.5 !h-2.5 !bg-slate-300 !border-2 !border-white"
        />

        {/* Department Accent Top Stripe */}
        <div className={`h-1.5 w-full ${deptAccent.bar}`} />

        <div className="p-4 space-y-3">
          {/* Top Row: Avatar + Role Badge + Dept */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar name={data.title} size="sm" />
              <div className="min-w-0">
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    isExecutive
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : isManagerial
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  <LevelIcon className="w-2.5 h-2.5" />
                  {roleKindLabel}
                </span>
              </div>
            </div>

            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border truncate max-w-[100px] ${deptAccent.bg} ${deptAccent.text} ${deptAccent.border}`}
            >
              {data.department_code}
            </span>
          </div>

          {/* Role Title & ID */}
          <div>
            <h4 className="text-sm font-bold text-slate-900 tracking-tight line-clamp-2 leading-snug group-hover:text-indigo-700 transition-colors">
              {data.title}
            </h4>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/80">
                {data.role_id}
              </span>

              {data.is_consolidated && (
                <Badge tone="warning">
                  <Layers className="w-2.5 h-2.5 mr-0.5 inline" />
                  Consolidated
                </Badge>
              )}
            </div>
          </div>

          {/* Mandate / Footer */}
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="truncate">
              {data.responsibilities?.[0] || data.department_name || 'Operational mandate'}
            </span>

            {childCount > 0 && data.onToggleCollapse && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  data.onToggleCollapse?.(data.role_id);
                }}
                title={data.isCollapsed ? 'Expand team' : 'Collapse team'}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200/80 font-semibold text-[10px] transition-colors"
              >
                {data.isCollapsed ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
                <span>{childCount}</span>
              </button>
            )}
          </div>
        </div>

        <Handle
          type="source"
          position={Position.Bottom}
          className="!w-2.5 !h-2.5 !bg-indigo-500 !border-2 !border-white"
        />
      </div>
    );
  }
);
OrgRoleNode.displayName = 'OrgRoleNode';
