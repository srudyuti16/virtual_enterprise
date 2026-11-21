import React, { useState } from 'react';
import { X, Sparkles, Network, AlertCircle } from 'lucide-react';
import { OrgGenerateRequest } from '../../types/organization';

interface GenerateOrgModalProps {
  currentStage?: string;
  onGenerate: (data: OrgGenerateRequest) => Promise<void>;
  onClose: () => void;
  isLoading: boolean;
}

export const GenerateOrgModal: React.FC<GenerateOrgModalProps> = ({
  currentStage,
  onGenerate,
  onClose,
  isLoading,
}) => {
  const [targetStage, setTargetStage] = useState(currentStage || 'MVP');
  const [model, setModel] = useState('llama3.1:latest');
  const [customRequirements, setCustomRequirements] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await onGenerate({
        target_stage: targetStage,
        model: model || undefined,
        custom_requirements: customRequirements.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
          err.message ||
          'Failed to generate organizational hierarchy.'
      );
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Network className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Generate Organizational Hierarchy
              </h3>
              <p className="text-xs text-slate-400">
                AI synthesizes departments, roles, reporting lines, and KPIs
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-red-950/50 border border-red-800/50 rounded-lg text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-300 mb-1.5">
              Target Venture Lifecycle Stage
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { stage: 'IDEATION', label: 'Ideation', desc: '1-3 roles, highly consolidated' },
                { stage: 'MVP', label: 'MVP', desc: '3-6 roles, lean operations' },
                { stage: 'EARLY_STAGE', label: 'Early Stage', desc: 'Specialized lead roles' },
                { stage: 'GROWTH', label: 'Growth', desc: 'Department heads + managers' },
                { stage: 'SCALE', label: 'Scale', desc: 'Multi-tiered operational enterprise' },
              ].map((s) => (
                <button
                  type="button"
                  key={s.stage}
                  onClick={() => setTargetStage(s.stage)}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    targetStage === s.stage
                      ? 'bg-blue-600/20 border-blue-500 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <span className="block font-semibold text-xs text-slate-200">
                    {s.label}
                  </span>
                  <span className="block text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                    {s.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-300 mb-1">
              LLM Reasoning Model
            </label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. llama3.1:latest or qwen2.5:14b"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-blue-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Deterministic provider interface with strict JSON schema enforcement
            </p>
          </div>

          <div>
            <label className="block font-semibold text-slate-300 mb-1">
              Founder Strategic Directives & Custom Requirements (Optional)
            </label>
            <textarea
              rows={3}
              value={customRequirements}
              onChange={(e) => setCustomRequirements(e.target.value)}
              placeholder="e.g. Prioritize automated QA testing; consolidate sales and marketing under Head of Growth; strictly 4 positions max."
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:opacity-60 text-white font-medium rounded-lg transition flex items-center gap-1.5 shadow-lg shadow-blue-500/20"
            >
              {isLoading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Generating Hierarchy...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Synthesize Organization
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
