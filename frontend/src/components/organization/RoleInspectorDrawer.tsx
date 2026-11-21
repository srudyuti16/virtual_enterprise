import React, { useState, useEffect } from 'react';
import {
  X,
  Edit3,
  Trash2,
  CheckCircle,
  AlertTriangle,
  Crown,
  Shield,
  Cpu,
  Layers,
  Wrench,
  Award,
  BookOpen,
} from 'lucide-react';
import { OrgDepartment, OrgRole, OrgRoleLevel } from '../../types/organization';

interface RoleInspectorDrawerProps {
  role: OrgRole | null;
  allRoles: OrgRole[];
  departments: OrgDepartment[];
  isEditingOrg: boolean;
  onClose: () => void;
  onUpdateRole: (updatedRole: OrgRole) => void;
  onDeleteRole: (roleId: string) => void;
}

export const RoleInspectorDrawer: React.FC<RoleInspectorDrawerProps> = ({
  role,
  allRoles,
  departments,
  isEditingOrg,
  onClose,
  onUpdateRole,
  onDeleteRole,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<OrgRole | null>(null);

  // Form array input string buffers
  const [respText, setRespText] = useState('');
  const [delivText, setDelivText] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [toolsText, setToolsText] = useState('');
  const [kpisText, setKpisText] = useState('');

  useEffect(() => {
    if (role) {
      setFormData({ ...role });
      setRespText((role.responsibilities || []).join('\n'));
      setDelivText((role.deliverables || []).join('\n'));
      setSkillsText((role.skills || []).join('\n'));
      setToolsText((role.tools || []).join(', '));
      setKpisText((role.kpis || []).join('\n'));
      setIsEditing(false);
    } else {
      setFormData(null);
    }
  }, [role]);

  if (!role || !formData) return null;

  const handleSave = () => {
    const updated: OrgRole = {
      ...formData,
      responsibilities: respText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      deliverables: delivText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      skills: skillsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      tools: toolsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      kpis: kpisText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    onUpdateRole(updated);
    setIsEditing(false);
  };

  const isExecutive = formData.level === 'EXECUTIVE';
  const isManagerial = formData.level === 'MANAGERIAL';
  const LevelIcon = isExecutive ? Crown : isManagerial ? Shield : Cpu;

  // Potential managers (cannot report to self)
  const reportingOptions = allRoles.filter((r) => r.role_id !== formData.role_id);

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-md bg-white border-l border-slate-200 shadow-2xl z-40 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200 text-slate-900">
      {/* Drawer Header */}
      <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200">
            <LevelIcon className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider">
              {formData.role_id}
            </span>
            <h3 className="text-base font-bold text-slate-900 leading-tight truncate max-w-[260px]">
              {formData.title}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {isEditingOrg && !isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition"
              title="Edit Role Specifications"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}
          {isEditingOrg && (
            <button
              onClick={() => onDeleteRole(formData.role_id)}
              className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition"
              title="Delete Role"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Drawer Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
        {isEditing ? (
          /* EDIT MODE FORM */
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Role Title
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department
                </label>
                <select
                  value={formData.department_code}
                  onChange={(e) =>
                    setFormData({ ...formData, department_code: e.target.value })
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Seniority Level
                </label>
                <select
                  value={formData.level}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      level: e.target.value as OrgRoleLevel,
                    })
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="EXECUTIVE">EXECUTIVE</option>
                  <option value="MANAGERIAL">MANAGERIAL</option>
                  <option value="OPERATIONAL">OPERATIONAL</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reports To (Parent Position)
              </label>
              <select
                value={formData.reports_to || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    reports_to: e.target.value ? e.target.value : null,
                  })
                }
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">None (Root Position / CEO)</option>
                {reportingOptions.map((r) => (
                  <option key={r.role_id} value={r.role_id}>
                    {r.role_id} - {r.title}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Note: In VEOS, exactly one root position must have reports_to = None.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="is_consolidated"
                checked={formData.is_consolidated}
                onChange={(e) =>
                  setFormData({ ...formData, is_consolidated: e.target.checked })
                }
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <label
                htmlFor="is_consolidated"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5 text-amber-600" />
                Consolidated multi-mandate role (early-stage optimization)
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Responsibilities (one per line)
              </label>
              <textarea
                rows={3}
                value={respText}
                onChange={(e) => setRespText(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deliverables (one per line)
              </label>
              <textarea
                rows={2}
                value={delivText}
                onChange={(e) => setDelivText(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Required Tools (comma separated)
              </label>
              <input
                type="text"
                value={toolsText}
                onChange={(e) => setToolsText(e.target.value)}
                placeholder="Docker, PostgreSQL, FastAPI, Git"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Key Performance Indicators (KPIs) (one per line)
              </label>
              <textarea
                rows={2}
                value={kpisText}
                onChange={(e) => setKpisText(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Strategic Explanation
              </label>
              <textarea
                rows={2}
                value={formData.explanation}
                onChange={(e) =>
                  setFormData({ ...formData, explanation: e.target.value })
                }
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleSave}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs transition shadow-sm"
              >
                Apply Changes
              </button>
              <button
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs border border-slate-200 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          /* READ-ONLY INSPECTOR VIEW */
          <div className="space-y-5">
            {/* Metadata Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  isExecutive
                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                    : isManagerial
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <LevelIcon className="w-3.5 h-3.5" />
                {formData.level}
              </span>

              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                Dept: {formData.department_code}
              </span>

              {formData.is_consolidated && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                  <Layers className="w-3.5 h-3.5" />
                  Consolidated Role
                </span>
              )}
            </div>

            {/* Reporting Hierarchy */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Reporting Structure
              </span>
              <p className="text-sm text-slate-800">
                Reports To:{' '}
                {formData.reports_to ? (
                  <span className="font-mono text-blue-700 font-semibold">
                    {formData.reports_to}
                  </span>
                ) : (
                  <span className="text-emerald-700 font-semibold">
                    None (Enterprise Root Position)
                  </span>
                )}
              </p>
            </div>

            {/* Strategic Rationale */}
            {formData.explanation && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                  Strategic Mandate
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                  {formData.explanation}
                </p>
              </div>
            )}

            {/* Responsibilities */}
            {formData.responsibilities && formData.responsibilities.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                  Core Responsibilities
                </h4>
                <ul className="space-y-1.5">
                  {formData.responsibilities.map((r, i) => (
                    <li
                      key={i}
                      className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200 flex items-start gap-2"
                    >
                      <span className="text-blue-600 font-bold">•</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Deliverables */}
            {formData.deliverables && formData.deliverables.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                  <Award className="w-3.5 h-3.5 text-purple-600" />
                  Tangible Deliverables
                </h4>
                <ul className="space-y-1.5">
                  {formData.deliverables.map((d, i) => (
                    <li
                      key={i}
                      className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200 flex items-start gap-2"
                    >
                      <span className="text-purple-600 font-bold">•</span>
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Tools & Tech Stack */}
            {formData.tools && formData.tools.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                  <Wrench className="w-3.5 h-3.5 text-amber-600" />
                  Tools & Capabilities
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {formData.tools.map((t, i) => (
                    <span
                      key={i}
                      className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* KPIs */}
            {formData.kpis && formData.kpis.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                  <AlertTriangle className="w-3.5 h-3.5 text-cyan-600" />
                  Key Performance Indicators
                </h4>
                <ul className="space-y-1.5">
                  {formData.kpis.map((kpi, i) => (
                    <li
                      key={i}
                      className="text-xs text-cyan-900 bg-cyan-50 p-2.5 rounded-lg border border-cyan-200 font-mono"
                    >
                      {kpi}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
