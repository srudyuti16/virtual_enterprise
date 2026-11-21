import React, { useState } from 'react';
import { X, Plus, Layers } from 'lucide-react';
import { OrgDepartment, OrgRole, OrgRoleLevel } from '../../types/organization';

interface AddRoleModalProps {
  departments: OrgDepartment[];
  existingRoles: OrgRole[];
  onAddRole: (newRole: OrgRole) => void;
  onClose: () => void;
}

export const AddRoleModal: React.FC<AddRoleModalProps> = ({
  departments,
  existingRoles,
  onAddRole,
  onClose,
}) => {
  const [roleId, setRoleId] = useState('');
  const [title, setTitle] = useState('');
  const [departmentCode, setDepartmentCode] = useState(
    departments[0]?.code || 'CORE_ENG'
  );
  const [level, setLevel] = useState<OrgRoleLevel>('OPERATIONAL');
  const [reportsTo, setReportsTo] = useState<string>(
    existingRoles[0]?.role_id || ''
  );
  const [responsibilitiesText, setResponsibilitiesText] = useState('');
  const [toolsText, setToolsText] = useState('');
  const [explanation, setExplanation] = useState('');
  const [isConsolidated, setIsConsolidated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = roleId.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');

    if (!cleanId) {
      setError('A unique Role ID is required.');
      return;
    }

    if (existingRoles.some((r) => r.role_id === cleanId)) {
      setError(`Role ID "${cleanId}" already exists in the organization.`);
      return;
    }

    if (!title.trim()) {
      setError('Role title is required.');
      return;
    }

    const newRole: OrgRole = {
      role_id: cleanId,
      title: title.trim(),
      department_code: departmentCode,
      level,
      reports_to: reportsTo || null,
      responsibilities: responsibilitiesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      deliverables: [],
      skills: [],
      tools: toolsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      kpis: [],
      is_consolidated: isConsolidated,
      explanation: explanation.trim() || 'Role added manually by founder.',
    };

    onAddRole(newRole);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Add Position to Hierarchy</h3>
              <p className="text-xs text-slate-400">
                Define an operational, managerial, or executive mandate
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-2.5 bg-red-950/50 border border-red-800/50 rounded-lg text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-400 mb-1">
                Role ID (Unique)
              </label>
              <input
                type="text"
                placeholder="e.g. LEAD_DEVOPS"
                value={roleId}
                onChange={(e) => setRoleId(e.target.value.toUpperCase())}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-400 mb-1">
                Seniority Level
              </label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as OrgRoleLevel)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              >
                <option value="OPERATIONAL">OPERATIONAL</option>
                <option value="MANAGERIAL">MANAGERIAL</option>
                <option value="EXECUTIVE">EXECUTIVE</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-400 mb-1">
              Role Title
            </label>
            <input
              type="text"
              placeholder="e.g. Senior DevOps & Cloud Infrastructure Engineer"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-400 mb-1">
                Department
              </label>
              <select
                value={departmentCode}
                onChange={(e) => setDepartmentCode(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              >
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} - {d.name}
                  </option>
                ))}
                <option value="EXECUTIVE">EXECUTIVE</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-400 mb-1">
                Reports To
              </label>
              <select
                value={reportsTo}
                onChange={(e) => setReportsTo(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              >
                {existingRoles.map((r) => (
                  <option key={r.role_id} value={r.role_id}>
                    {r.role_id} - {r.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="new_is_consolidated"
              checked={isConsolidated}
              onChange={(e) => setIsConsolidated(e.target.checked)}
              className="rounded bg-slate-950 border-slate-700 text-blue-600 focus:ring-blue-500"
            />
            <label
              htmlFor="new_is_consolidated"
              className="font-medium text-slate-300 flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              Consolidated multi-mandate position
            </label>
          </div>

          <div>
            <label className="block font-semibold text-slate-400 mb-1">
              Responsibilities (one per line)
            </label>
            <textarea
              rows={2}
              placeholder="Deploy Terraform pipelines&#10;Monitor latency metrics"
              value={responsibilitiesText}
              onChange={(e) => setResponsibilitiesText(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white font-mono focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-400 mb-1">
              Tools & Stack (comma separated)
            </label>
            <input
              type="text"
              placeholder="Docker, Kubernetes, AWS, Prometheus"
              value={toolsText}
              onChange={(e) => setToolsText(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-400 mb-1">
              Rationale / Explanation
            </label>
            <textarea
              rows={2}
              placeholder="Why this position is essential to current operations"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-lg transition shadow-lg shadow-blue-500/20"
            >
              Add Position
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
