import React, { useState } from 'react';
import { BusinessAnalysis, StructuredBusinessBlueprint } from '../../types/intelligence';
import { intelligenceApi } from '../../api/intelligenceApi';
import {
  BrainCircuit,
  CheckCircle2,
  Layers,
  ShieldAlert,
  GitBranch,
  Edit3,
  Save,
  Check,
  Building2,
  Users,
  Target,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';

interface Props {
  enterpriseId: string;
  analyses: BusinessAnalysis[];
  activeAnalysis: BusinessAnalysis | null;
  onSelectAnalysis: (analysis: BusinessAnalysis) => void;
  onAnalysisUpdated: (updated: BusinessAnalysis) => void;
  onOpenGenerateModal: () => void;
}

export const BlueprintViewer: React.FC<Props> = ({
  enterpriseId,
  analyses,
  activeAnalysis,
  onSelectAnalysis,
  onAnalysisUpdated,
  onOpenGenerateModal,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editableBlueprint, setEditableBlueprint] = useState<StructuredBusinessBlueprint | null>(
    activeAnalysis?.blueprint_data || null
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sync state when activeAnalysis changes
  React.useEffect(() => {
    if (activeAnalysis) {
      setEditableBlueprint(activeAnalysis.blueprint_data);
      setIsEditing(false);
      setActionMessage(null);
    }
  }, [activeAnalysis]);

  if (!activeAnalysis || !editableBlueprint) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 mx-auto flex items-center justify-center">
          <BrainCircuit className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">No Business Blueprint Generated Yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Run the Business Intelligence Engine to identify your tailored departments, operational capabilities,
            inter-departmental dependencies, and key market uncertainties.
          </p>
        </div>
        <button
          onClick={onOpenGenerateModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all"
        >
          <Sparkles className="w-4 h-4" />
          Generate First AI Blueprint
        </button>
      </div>
    );
  }

  const handleSaveEdits = async () => {
    setIsSaving(true);
    setActionMessage(null);
    try {
      const updated = await intelligenceApi.updateBlueprint(
        enterpriseId,
        activeAnalysis.id,
        editableBlueprint
      );
      onAnalysisUpdated(updated);
      setIsEditing(false);
      setActionMessage({ type: 'success', text: 'Founder modifications saved successfully.' });
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.response?.data?.detail || 'Failed to save modifications.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleApprove = async () => {
    setIsApproving(true);
    setActionMessage(null);
    try {
      const approved = await intelligenceApi.approveBlueprint(enterpriseId, activeAnalysis.id, true);
      onAnalysisUpdated(approved);
      setActionMessage({
        type: 'success',
        text: 'Blueprint officially approved! Corporate profile updated.',
      });
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.response?.data?.detail || 'Failed to approve blueprint.' });
    } finally {
      setIsApproving(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'MODIFIED':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'GENERATED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'SUPERSEDED':
        return 'bg-slate-100 text-slate-600 border-slate-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'CRITICAL':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'HIGH':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'MEDIUM':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Blueprint Header & Version Control Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5">
              <span className="text-xs font-mono font-bold text-blue-600 uppercase tracking-wider flex items-center gap-1.5">
                <BrainCircuit className="w-4 h-4" />
                Business Blueprint v{activeAnalysis.version}
              </span>
              <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${getStatusBadge(activeAnalysis.status)}`}>
                {activeAnalysis.status}
              </span>
              <span className="text-xs text-slate-400 font-mono">
                Model: {activeAnalysis.model_name} ({activeAnalysis.llm_provider})
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {editableBlueprint.industry}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Business Model: <strong className="text-slate-800">{editableBlueprint.business_model}</strong>
            </p>
          </div>

          {/* Action Buttons & Version Picker */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Version Switcher */}
            <select
              value={activeAnalysis.id}
              onChange={(e) => {
                const selected = analyses.find((a) => a.id === e.target.value);
                if (selected) onSelectAnalysis(selected);
              }}
              className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 font-medium"
            >
              {analyses.map((a) => (
                <option key={a.id} value={a.id}>
                  v{a.version} ({a.status}) &bull; {new Date(a.created_at).toLocaleDateString()}
                </option>
              ))}
            </select>

            <button
              onClick={onOpenGenerateModal}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              New Analysis
            </button>

            {isEditing ? (
              <button
                disabled={isSaving}
                onClick={handleSaveEdits}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Saving...' : 'Save Edits'}
              </button>
            ) : (
              <button
                onClick={() => setIsEditing(true)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Blueprint
              </button>
            )}

            {activeAnalysis.status !== 'APPROVED' && (
              <button
                disabled={isApproving}
                onClick={handleApprove}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {isApproving ? 'Approving...' : 'Approve Blueprint'}
              </button>
            )}
          </div>
        </div>

        {/* Action Status Feedback */}
        {actionMessage && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs flex items-center gap-2 ${
              actionMessage.type === 'success'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium'
                : 'bg-rose-50 border border-rose-200 text-rose-700 font-medium'
            }`}
          >
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            )}
            <span>{actionMessage.text}</span>
          </div>
        )}

        {/* Executive Summary */}
        <div className="mt-5 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Executive Synthesis
          </span>
          {isEditing ? (
            <textarea
              rows={3}
              value={editableBlueprint.executive_summary}
              onChange={(e) =>
                setEditableBlueprint({ ...editableBlueprint, executive_summary: e.target.value })
              }
              className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
            />
          ) : (
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              {editableBlueprint.executive_summary}
            </p>
          )}
        </div>
      </div>

      {/* Grid: Audience & Strategic Objectives */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Target Audience */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Target Audience & Ideal Customer Profile
            </h3>
          </div>
          <div className="space-y-2">
            {editableBlueprint.target_audience.map((aud, idx) => (
              <div
                key={idx}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 flex items-start gap-2"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 flex-shrink-0" />
                <span>{aud}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Strategic Objectives */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Strategic Corporate Objectives
            </h3>
          </div>
          <div className="space-y-2">
            {editableBlueprint.strategic_objectives.map((obj, idx) => (
              <div
                key={idx}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 flex items-start gap-2"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 flex-shrink-0" />
                <span>{obj}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tailor-Made Departments Section (No Hardcoding) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600" />
              Tailored Departments Recommended ({editableBlueprint.required_departments.length})
            </h3>
            <p className="text-xs text-slate-500">
              Designed from first principles specifically for this business model.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {editableBlueprint.required_departments.map((dept, idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 hover:border-slate-300 shadow-sm transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-700 px-2 py-0.5 rounded bg-blue-50 border border-blue-200">
                      {dept.code}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">{dept.name}</h4>
                  </div>
                </div>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getPriorityColor(dept.priority)}`}>
                  {dept.priority}
                </span>
              </div>

              <p className="text-xs text-slate-600 italic">
                &ldquo;{dept.rationale}&rdquo;
              </p>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  Specialist Roles:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {dept.suggested_roles.map((r, rIdx) => (
                    <span
                      key={rIdx}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-medium"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  Key Mandates & Deliverables:
                </span>
                <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                  {dept.key_responsibilities.map((resp, respIdx) => (
                    <li key={respIdx}>{resp}</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Operational Capabilities & Dependencies */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Operational Capabilities */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Operational Capabilities & Priorities ({editableBlueprint.operational_capabilities.length})
            </h3>
          </div>

          <div className="space-y-3">
            {editableBlueprint.operational_capabilities.map((cap, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">{cap.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-600 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-medium">
                      {cap.owning_department_code}
                    </span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getPriorityColor(cap.priority)}`}>
                      {cap.priority}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{cap.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Dependencies */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-indigo-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Inter-Departmental & Capability Dependencies ({editableBlueprint.dependencies.length})
            </h3>
          </div>

          <div className="space-y-3">
            {editableBlueprint.dependencies.map((dep, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
              >
                <div className="flex items-center gap-2 text-xs font-mono font-semibold">
                  <span className="text-blue-700">{dep.capability_or_department}</span>
                  <span className="text-slate-400">&rarr; depends on &rarr;</span>
                  <span className="text-indigo-700">{dep.depends_on}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{dep.reason}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Assumptions & Uncertainties */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Critical Assumptions, Market Hypotheses & Uncertainties
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {editableBlueprint.assumptions_and_uncertainties.map((item, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                    item.type === 'RISK'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : item.type === 'UNCERTAINTY'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                  }`}
                >
                  {item.type}
                </span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getPriorityColor(item.impact)}`}>
                  Impact: {item.impact}
                </span>
              </div>
              <p className="text-xs text-slate-800">{item.description}</p>
              <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                <strong className="text-slate-700">Mitigation Strategy:</strong> {item.mitigation_strategy}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
