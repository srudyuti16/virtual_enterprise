import React, { useState } from 'react';
import { intelligenceApi } from '../../api/intelligenceApi';
import { BusinessAnalysis } from '../../types/intelligence';
import { Sparkles, X, BrainCircuit, AlertCircle, Loader2 } from 'lucide-react';

interface Props {
  enterpriseId: string;
  defaultDescription: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (analysis: BusinessAnalysis) => void;
}

export const GenerateAnalysisModal: React.FC<Props> = ({
  enterpriseId,
  defaultDescription,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [description, setDescription] = useState(defaultDescription);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || description.trim().length < 10) {
      setError('Please provide a business description of at least 10 characters.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const result = await intelligenceApi.generateBlueprint(enterpriseId, {
        business_description: description.trim(),
      });
      onSuccess(result);
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Failed to generate blueprint';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white border border-slate-200 w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Business Intelligence Engine</h2>
              <p className="text-xs text-slate-500">Synthesize structured enterprise blueprint via LLM</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleGenerate} className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Business Model & Operational Description *
            </label>
            <p className="text-xs text-slate-500 mb-2">
              The intelligence engine analyzes this input to dynamically identify tailor-made departments,
              operational capabilities, dependencies, and critical uncertainties without generic templates.
            </p>
            <textarea
              rows={5}
              required
              disabled={isLoading}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your business model, customer segments, operational requirements, and core technological stack..."
              className="block w-full p-3.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-[11px] space-y-1">
            <span className="font-bold block text-blue-800">Autonomous Reasoning Invariant:</span>
            Departments and capabilities are generated through first-principles reasoning about your specific
            business description, completely avoiding rigid industry-to-department hardcoding.
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-all disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isLoading}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Synthesizing Blueprint...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate AI Blueprint</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
