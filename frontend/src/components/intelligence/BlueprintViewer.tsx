import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState } from '../ui';
import { toast } from '../../stores/useToastStore';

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

  useEffect(() => {
    if (activeAnalysis) {
      setEditableBlueprint(activeAnalysis.blueprint_data);
      setIsEditing(false);
    }
  }, [activeAnalysis]);

  if (!activeAnalysis || !editableBlueprint) {
    return (
      <EmptyState
        icon={<BrainCircuit className="w-6 h-6" />}
        title="No strategic AI blueprint generated yet"
        description="Analyze your business model to identify tailor-made departments, operational capabilities, dependencies, and risk assumptions."
        primaryAction={{
          label: 'Generate First AI Blueprint',
          icon: <Sparkles className="w-4 h-4" />,
          onClick: onOpenGenerateModal,
        }}
      />
    );
  }

  const handleSaveEdits = async () => {
    setIsSaving(true);
    try {
      const updated = await intelligenceApi.updateBlueprint(
        enterpriseId,
        activeAnalysis.id,
        editableBlueprint
      );
      onAnalysisUpdated(updated);
      setIsEditing(false);
      toast.success('Blueprint modifications saved');
    } catch (err: any) {
      toast.error('Failed to save blueprint edits', err.response?.data?.detail || err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleApprove = async () => {
    setIsApproving(true);
    try {
      const approved = await intelligenceApi.approveBlueprint(enterpriseId, activeAnalysis.id, true);
      onAnalysisUpdated(approved);
      toast.success('Blueprint officially approved', 'Corporate strategic profile updated.');
    } catch (err: any) {
      toast.error('Failed to approve blueprint', err.response?.data?.detail || err.message);
    } finally {
      setIsApproving(false);
    }
  };

  const getStatusTone = (status: string): 'success' | 'warning' | 'indigo' | 'neutral' => {
    switch (status) {
      case 'APPROVED':
        return 'success';
      case 'MODIFIED':
        return 'warning';
      case 'GENERATED':
        return 'indigo';
      default:
        return 'neutral';
    }
  };

  const getPriorityTone = (priority: string): 'danger' | 'warning' | 'indigo' | 'neutral' => {
    switch (priority) {
      case 'CRITICAL':
        return 'danger';
      case 'HIGH':
        return 'warning';
      case 'MEDIUM':
        return 'indigo';
      default:
        return 'neutral';
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header & Controls */}
      <Card padding="lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="text-xs font-mono font-bold text-indigo-600 uppercase tracking-wider flex items-center gap-1.5">
                <BrainCircuit className="w-4 h-4" />
                Blueprint v{activeAnalysis.version}
              </span>
              <Badge tone={getStatusTone(activeAnalysis.status)} dot>
                {activeAnalysis.status}
              </Badge>
              <span className="text-[11px] text-slate-400 font-mono">
                {activeAnalysis.model_name} ({activeAnalysis.llm_provider})
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              {editableBlueprint.industry}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Business Model: <strong className="text-slate-800">{editableBlueprint.business_model}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeAnalysis.id}
              onChange={(e) => {
                const selected = analyses.find((a) => a.id === e.target.value);
                if (selected) onSelectAnalysis(selected);
              }}
              className="h-8 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 font-medium"
            >
              {analyses.map((a) => (
                <option key={a.id} value={a.id}>
                  v{a.version} ({a.status}) • {new Date(a.created_at).toLocaleDateString()}
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              size="sm"
              leftIcon={<Sparkles className="w-3.5 h-3.5 text-indigo-600" />}
              onClick={onOpenGenerateModal}
            >
              New Analysis
            </Button>

            {isEditing ? (
              <Button
                variant="primary"
                size="sm"
                loading={isSaving}
                leftIcon={<Save className="w-3.5 h-3.5" />}
                onClick={handleSaveEdits}
              >
                Save Edits
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                onClick={() => setIsEditing(true)}
              >
                Edit
              </Button>
            )}

            {activeAnalysis.status !== 'APPROVED' && (
              <Button
                variant="success"
                size="sm"
                loading={isApproving}
                leftIcon={<Check className="w-3.5 h-3.5" />}
                onClick={handleApprove}
              >
                Approve Blueprint
              </Button>
            )}
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Executive Synthesis
          </span>
          {isEditing ? (
            <textarea
              rows={3}
              value={editableBlueprint.executive_summary}
              onChange={(e) =>
                setEditableBlueprint({ ...editableBlueprint, executive_summary: e.target.value })
              }
              className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          ) : (
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50/80 p-4 rounded-xl border border-slate-200/80">
              {editableBlueprint.executive_summary}
            </p>
          )}
        </div>
      </Card>

      {/* Target Audience & Strategic Objectives */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader
            title="Target Audience & ICP"
            icon={<Users className="w-4 h-4 text-indigo-600" />}
          />
          <div className="mt-4 space-y-2">
            {editableBlueprint.target_audience.map((aud, idx) => (
              <div
                key={idx}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-800 flex items-start gap-2.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 mt-1.5 shrink-0" />
                <span>{aud}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Strategic Corporate Objectives"
            icon={<Target className="w-4 h-4 text-emerald-600" />}
          />
          <div className="mt-4 space-y-2">
            {editableBlueprint.strategic_objectives.map((obj, idx) => (
              <div
                key={idx}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-800 flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span>{obj}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Recommended Departments */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600" />
            Recommended Departments ({editableBlueprint.required_departments.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Generated from first principles specifically for your enterprise operations.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {editableBlueprint.required_departments.map((dept, idx) => (
            <Card key={idx} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] font-bold text-indigo-700 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80">
                    {dept.code}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 truncate">{dept.name}</h4>
                </div>
                <Badge tone={getPriorityTone(dept.priority)}>{dept.priority}</Badge>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">{dept.rationale}</p>

              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Specialist Roles
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {dept.suggested_roles.map((r, rIdx) => (
                    <span
                      key={rIdx}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80 text-[11px] font-medium"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Core Mandates
                </span>
                <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                  {dept.key_responsibilities.map((resp, respIdx) => (
                    <li key={respIdx}>{resp}</li>
                  ))}
                </ul>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Capabilities & Dependencies */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <CardHeader
            title={`Operational Capabilities (${editableBlueprint.operational_capabilities.length})`}
            icon={<Layers className="w-4 h-4 text-indigo-600" />}
          />
          <div className="space-y-2.5">
            {editableBlueprint.operational_capabilities.map((cap, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">{cap.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-slate-600 px-1.5 py-0.5 rounded bg-white border border-slate-200">
                      {cap.owning_department_code}
                    </span>
                    <Badge tone={getPriorityTone(cap.priority)}>{cap.priority}</Badge>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{cap.description}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <CardHeader
            title={`Capability Dependencies (${editableBlueprint.dependencies.length})`}
            icon={<GitBranch className="w-4 h-4 text-indigo-600" />}
          />
          <div className="space-y-2.5">
            {editableBlueprint.dependencies.map((dep, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-semibold">
                  <span className="text-indigo-700">{dep.capability_or_department}</span>
                  <span className="text-slate-400">→ depends on →</span>
                  <span className="text-violet-700">{dep.depends_on}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{dep.reason}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Assumptions & Risks */}
      <Card className="space-y-4">
        <CardHeader
          title="Assumptions, Risks & Uncertainties"
          icon={<ShieldAlert className="w-4 h-4 text-amber-600" />}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {editableBlueprint.assumptions_and_uncertainties.map((item, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2"
            >
              <div className="flex items-center justify-between">
                <Badge
                  tone={
                    item.type === 'RISK'
                      ? 'danger'
                      : item.type === 'UNCERTAINTY'
                      ? 'warning'
                      : 'indigo'
                  }
                >
                  {item.type}
                </Badge>
                <Badge tone={getPriorityTone(item.impact)}>Impact: {item.impact}</Badge>
              </div>
              <p className="text-xs text-slate-800 leading-relaxed">{item.description}</p>
              <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200/70">
                <strong className="text-slate-700">Mitigation:</strong> {item.mitigation_strategy}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
