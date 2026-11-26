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
import { Card, Button, Badge } from '../ui';
import { toast } from '../../stores/useToastStore';

interface CommandBarProps {
  enterpriseId: string;
  onActionExecuted: () => void;
  inputRef?: React.RefObject<HTMLInputElement>;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  enterpriseId,
  onActionExecuted,
  inputRef,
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

      if (!action.requires_confirmation && action.action_type !== 'UNKNOWN') {
        await handleExecute(action);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Failed to interpret executive command.';
      setError(msg);
      toast.error('Command interpretation failed', msg);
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
        const msg = `Executed: ${result.explanation}`;
        setExecutionMessage(msg);
        setInstruction('');
        toast.success('Directive executed', result.explanation);
        onActionExecuted();
      } else {
        const errMsg = result.execution_result?.error || 'Action could not be executed.';
        setError(errMsg);
        toast.error('Execution blocked', errMsg);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Failed to execute executive action.';
      setError(msg);
      toast.error('Execution error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <Card className="space-y-4 border-indigo-200/70">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600 shrink-0">
            <Terminal className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Command AI
              </h3>
              <Badge tone="indigo">Natural Language</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Translate founder instructions into governed operations, task assignments, or live queries.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {quickCommands.map((qc, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setInstruction(qc);
                handleParse(qc);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 text-[11px] font-medium border border-slate-200/90 hover:border-indigo-200 transition-colors"
            >
              {qc}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleParse();
        }}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <div className="relative flex-1">
          <Sparkles className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            placeholder="e.g. 'Create project Core 2.0', 'Pause company operations', 'Query live metrics'..."
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            disabled={isParsing || isExecuting}
            className="w-full pl-10 pr-4 py-2.5 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={!instruction.trim()}
          loading={isParsing || isExecuting}
          leftIcon={isParsing ? <RotateCcw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        >
          {isParsing ? 'Interpreting...' : 'Run Command'}
        </Button>
      </form>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200/90 rounded-xl text-xs text-rose-700 flex items-center gap-2 animate-fadeIn font-medium">
          <XCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {executionMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200/90 rounded-xl text-xs text-emerald-700 flex items-center gap-2 animate-fadeIn font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{executionMessage}</span>
        </div>
      )}

      {proposedAction && proposedAction.requires_confirmation && !proposedAction.executed && (
        <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl space-y-3 animate-fadeIn">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-xs font-bold text-amber-900">
                  Executive Confirmation Required
                </h4>
                <Badge tone="warning">{proposedAction.action_type}</Badge>
              </div>
              <p className="text-xs text-slate-700 mt-1">{proposedAction.explanation}</p>
            </div>
          </div>

          {Object.keys(proposedAction.parameters || {}).length > 0 && (
            <pre className="text-[11px] font-mono bg-white p-3 rounded-xl border border-amber-200/80 text-slate-700 overflow-x-auto">
              {JSON.stringify(proposedAction.parameters, null, 2)}
            </pre>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-amber-200/70">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProposedAction(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={isExecuting}
              leftIcon={<Play className="w-3.5 h-3.5" />}
              onClick={() => handleExecute(proposedAction)}
            >
              Confirm & Authorize
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
};
