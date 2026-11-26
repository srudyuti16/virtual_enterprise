import React, { useState } from 'react';
import { X, Sparkles, Bot, AlertCircle } from 'lucide-react';
import { AgentProvisionRequest } from '../../types/agent';

interface ProvisionAgentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProvision: (data: AgentProvisionRequest) => Promise<void>;
  isLoading: boolean;
}

export const ProvisionAgentsModal: React.FC<ProvisionAgentsModalProps> = ({
  isOpen,
  onClose,
  onProvision,
  isLoading,
}) => {
  const [model, setModel] = useState('llama3.1:latest');
  const [provider, setProvider] = useState('ollama');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await onProvision({
        default_model: model.trim() || undefined,
        default_provider: provider,
      });
      onClose();
    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
          err.message ||
          'Failed to provision AI employees from organizational hierarchy.'
      );
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Provision AI Employees</h3>
              <p className="text-xs text-slate-500">
                Staff positions from approved organizational hierarchy
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-start gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-slate-700 text-[11px] leading-relaxed">
            This operation synthesizes persistent AI Employee instances for every position in your approved organization hierarchy, establishes topological reporting chains, and configures scoped operational permissions.
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              LLM Provider Backend
            </label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-medium"
            >
              <option value="ollama">Ollama (Local Private Inference / Auto Fallback)</option>
              <option value="mock">Autonomous Built-in Engine (Simulation)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Default Model Identifier
            </label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. llama3.1:latest or mistral:latest"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
            <p className="text-[11px] text-slate-500 mt-1">
              All agents will inherit this model by default; individual agent models can be tuned later.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium rounded-lg transition flex items-center gap-1.5 shadow-sm text-xs"
            >
              {isLoading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Provisioning Employees...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Staff Organization
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
