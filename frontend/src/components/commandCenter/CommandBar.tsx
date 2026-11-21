import React, { useState } from 'react';
import {
  Terminal,
  Sparkles,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Play,
  RotateCcw,
} from 'lucide-react';
import { commandCenterApi } from '../../api/commandCenterApi';
import { StructuredExecutiveAction } from '../../types/commandCenter';

interface CommandBarProps {
  enterpriseId: string;
  onActionExecuted: () => void;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  enterpriseId,
  onActionExecuted,
}) => {
  const [instruction, setInstruction] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [proposedAction, setProposedAction] = useState<StructuredExecutiveAction | null>(null);
  const [executionMessage, setExecutionMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const quickCommands = [
    'Query live metrics',
    'Pause company operations',
    'Resume company operations',
    'Create project Alpha',
  ];

  const handleParse = async (textToParse?: string) => {
    const text = textToParse || instruction;
    if (!text.trim() || isParsing) return;

    setIsParsing(true);
    setError(null);
    setExecutionMessage(null);

    try {
      const action = await commandCenterApi.parseCommand(enterpriseId, text.trim(), false);
      setProposedAction(action);

      // If safe and doesn't require confirmation, execute right away
      if (!action.requires_confirmation && action.action_type !== 'UNKNOWN') {
        await handleExecute(action);
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to interpret executive command.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleExecute = async (actionToRun: StructuredExecutiveAction) => {
    setIsExecuting(true);
    setError(null);
    try {
      const result = await commandCenterApi.executeCommand(enterpriseId, actionToRun);
      setProposedAction(result);
      if (result.executed) {
        setExecutionMessage(`Executed: ${result.explanation}`);
        setInstruction('');
        onActionExecuted();
      } else {
        setError(result.execution_result?.error || 'Action could not be executed.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to execute executive action.');
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
            <Terminal className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              Natural-Language Executive Command Bar
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            </h3>
            <p className="text-xs text-slate-500">
              Type directives to pause operations, approve deliverables, allocate capital, or query health.
            </p>
          </div>
        </div>

        {/* Quick Suggestion Pills */}
        <div className="hidden lg:flex items-center gap-2">
          <span className="text-[11px] text-slate-500 font-semibold">Quick Directives:</span>
          {quickCommands.map((qc, i) => (
            <button
              key={i}
              onClick={() => {
                setInstruction(qc);
                handleParse(qc);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-mono border border-slate-200 transition-all font-medium"
            >
              {qc}
            </button>
          ))}
        </div>
      </div>

      {/* Input Bar Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleParse();
        }}
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="e.g. 'Pause all operations for audit', 'Resume company operations', 'Approve task #4', 'Create project Core 2.0'..."
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            disabled={isParsing || isExecuting}
            className="w-full px-4 py-3 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent font-sans shadow-sm"
          />
        </div>

        <button
          type="submit"
          disabled={!instruction.trim() || isParsing || isExecuting}
          className="px-5 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition-all shadow-sm shrink-0"
        >
          {isParsing ? (
            <>
              <RotateCcw className="w-3.5 h-3.5 animate-spin" />
              Interpreting...
            </>
          ) : (
            <>
              <Send className="w-3.5 h-3.5" />
              Execute Directive
            </>
          )}
        </button>
      </form>

      {/* Error Banner */}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2 animate-fadeIn font-medium">
          <XCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Success Notification */}
      {executionMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700 flex items-center gap-2 animate-fadeIn font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{executionMessage}</span>
        </div>
      )}

      {/* Confirmation Required Modal / Card for Sensitive Actions */}
      {proposedAction && proposedAction.requires_confirmation && !proposedAction.executed && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-3 animate-fadeIn shadow-sm">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-2">
                Executive Confirmation Required
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 font-mono">
                  {proposedAction.action_type}
                </span>
              </h4>
              <p className="text-xs text-slate-700 mt-1">{proposedAction.explanation}</p>
            </div>
          </div>

          {/* Action Parameters Table */}
          {Object.keys(proposedAction.parameters || {}).length > 0 && (
            <div className="text-[11px] font-mono bg-white p-2.5 rounded-lg border border-amber-200 text-slate-700">
              {JSON.stringify(proposedAction.parameters, null, 2)}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-amber-200">
            <button
              onClick={() => setProposedAction(null)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              onClick={() => handleExecute(proposedAction)}
              disabled={isExecuting}
              className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 transition shadow-sm flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              {isExecuting ? 'Executing...' : 'Confirm & Authorize Action'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
