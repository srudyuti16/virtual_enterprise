import React, { memo } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { Crown, Shield, Cpu, Layers } from 'lucide-react';
import { OrgRole } from '../../types/organization';

export const OrgRoleNode: React.FC<NodeProps<OrgRole & { department_name?: string }>> = memo(
  ({ data, selected }) => {
    const isExecutive = data.level === 'EXECUTIVE';
    const isManagerial = data.level === 'MANAGERIAL';

    let levelBadgeColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    let cardBorderColor = 'border-slate-200 hover:border-slate-300';
    let LevelIcon = Cpu;

    if (isExecutive) {
      levelBadgeColor = 'bg-purple-50 text-purple-700 border-purple-200';
      cardBorderColor = 'border-purple-200 hover:border-purple-300';
      LevelIcon = Crown;
    } else if (isManagerial) {
      levelBadgeColor = 'bg-blue-50 text-blue-700 border-blue-200';
      cardBorderColor = 'border-blue-200 hover:border-blue-300';
      LevelIcon = Shield;
    }

    return (
      <div
        className={`w-72 rounded-xl bg-white border ${cardBorderColor} p-4 shadow-sm transition-all duration-150 ${
          selected ? 'ring-2 ring-blue-600 border-blue-600 shadow-md' : ''
        }`}
      >
        {/* ReactFlow Target Handle (Incoming reports-to / parent connection) */}
        <Handle
          type="target"
          position={Position.Top}
          className="!w-3 !h-3 !bg-slate-400 !border-2 !border-white"
        />

        {/* Header: Level & Department Badges */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${levelBadgeColor}`}
          >
            <LevelIcon className="w-3 h-3" />
            {data.level}
          </span>

          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 truncate max-w-[120px] font-medium">
            {data.department_code}
          </span>
        </div>

        {/* Role Title */}
        <h4 className="text-sm font-bold text-slate-900 tracking-tight line-clamp-2 leading-snug">
          {data.title}
        </h4>

        {/* Role Code & Consolidated Badge */}
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
          <span className="font-mono text-[11px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
            {data.role_id}
          </span>

          {data.is_consolidated && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
              <Layers className="w-2.5 h-2.5" />
              Consolidated
            </span>
          )}
        </div>

        {/* Key Responsibilities Preview */}
        {data.responsibilities && data.responsibilities.length > 0 && (
          <p className="mt-2 text-[11px] text-slate-500 line-clamp-1 italic">
            • {data.responsibilities[0]}
          </p>
        )}

        {/* ReactFlow Source Handle (Outgoing subordinates / child connection) */}
        <Handle
          type="source"
          position={Position.Bottom}
          className="!w-3 !h-3 !bg-blue-600 !border-2 !border-white"
        />
      </div>
    );
  }
);
OrgRoleNode.displayName = 'OrgRoleNode';
