import React, { useState } from 'react';
import { Project, ProjectCreateInput, ProjectStatus } from '../../types/task';
import { taskApi } from '../../api/taskApi';
import { X, Plus, FolderKanban, Calendar, DollarSign, Clock } from 'lucide-react';

interface ProjectModalProps {
  enterpriseId: string;
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  onProjectCreated: (project: Project) => void;
  onSelectProject?: (projectId: string | null) => void;
  selectedProjectId?: string | null;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  enterpriseId,
  isOpen,
  onClose,
  projects,
  onProjectCreated,
  onSelectProject,
  selectedProjectId,
}) => {
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetDeadline, setTargetDeadline] = useState('');
  const [budgetAllocated, setBudgetAllocated] = useState<number>(10000);
  const [status, setStatus] = useState<ProjectStatus>('PLANNING');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      const input: ProjectCreateInput = {
        name: name.trim(),
        description: description.trim() || undefined,
        target_deadline: targetDeadline ? new Date(targetDeadline).toISOString() : undefined,
        budget_allocated: budgetAllocated,
        status,
      };
      const created = await taskApi.createProject(enterpriseId, input);
      onProjectCreated(created);
      setName('');
      setDescription('');
      setTargetDeadline('');
      setBudgetAllocated(10000);
      setIsCreating(false);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to create project.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (st: ProjectStatus) => {
    switch (st) {
      case 'ACTIVE':
        return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Active</span>;
      case 'PLANNING':
        return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">Planning</span>;
      case 'COMPLETED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-400 border border-blue-500/30">Completed</span>;
      case 'ON_HOLD':
        return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-400 border border-amber-500/30">On Hold</span>;
      case 'CANCELLED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-rose-500/20 text-rose-400 border border-rose-500/30">Cancelled</span>;
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-3xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-wide">Enterprise Projects</h2>
              <p className="text-xs text-slate-400">Manage high-level company initiatives & milestones</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div className="p-3 text-sm text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl">
              {error}
            </div>
          )}

          {/* Action Row */}
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-slate-300">
              Active Strategic Projects ({projects.length})
            </div>
            {!isCreating && (
              <button
                onClick={() => setIsCreating(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition shadow-sm"
              >
                <Plus className="w-4 h-4" />
                New Project
              </button>
            )}
          </div>

          {/* New Project Form */}
          {isCreating && (
            <form onSubmit={handleSubmit} className="p-4 bg-slate-800/60 border border-indigo-500/30 rounded-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                <span className="text-sm font-semibold text-white">Create New Project</span>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Project Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Q3 Autonomous Logistics Expansion"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Strategic objectives, deliverables, and success metrics..."
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Initial Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="PLANNING">Planning</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ON_HOLD">On Hold</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Target Deadline</label>
                  <input
                    type="date"
                    value={targetDeadline}
                    onChange={(e) => setTargetDeadline(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Budget Allocation ($)</label>
                  <input
                    type="number"
                    value={budgetAllocated}
                    onChange={(e) => setBudgetAllocated(Number(e.target.value))}
                    min={0}
                    step={500}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-400 hover:text-white hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition shadow-sm"
                >
                  {isSubmitting ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          )}

          {/* Project List */}
          <div className="space-y-3">
            {projects.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-800 rounded-xl text-slate-500">
                <FolderKanban className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No strategic projects yet.</p>
                <p className="text-xs text-slate-600 mt-1">Create a project to organize tasks into cohesive milestones.</p>
              </div>
            ) : (
              projects.map((p) => {
                const isSelected = selectedProjectId === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => onSelectProject && onSelectProject(isSelected ? null : p.id)}
                    className={`p-4 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-950/30 border-indigo-500/50 shadow-md ring-1 ring-indigo-500/30'
                        : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/80 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-white text-sm">{p.name}</h3>
                          {getStatusBadge(p.status)}
                          {isSelected && (
                            <span className="text-[10px] bg-indigo-500 text-white px-2 py-0.5 rounded-full font-bold">
                              Viewing Tasks
                            </span>
                          )}
                        </div>
                        {p.description && (
                          <p className="text-xs text-slate-400 mt-1 line-clamp-2">{p.description}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-bold text-slate-300">
                          {p.completed_tasks}/{p.total_tasks}
                        </span>
                        <span className="text-[11px] text-slate-500 ml-1">tasks</span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Milestone Progress</span>
                        <span className="font-semibold text-slate-300">{p.progress_percentage}%</span>
                      </div>
                      <div className="w-full bg-slate-700/60 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-indigo-500 h-1.5 rounded-full transition-all duration-300"
                          style={{ width: `${p.progress_percentage}%` }}
                        />
                      </div>
                    </div>

                    {/* Metadata Footer */}
                    <div className="flex items-center gap-4 mt-3 pt-3 border-t border-slate-700/40 text-[11px] text-slate-400">
                      {p.target_deadline && (
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                          <span>Deadline: {new Date(p.target_deadline).toLocaleDateString()}</span>
                        </div>
                      )}
                      {p.budget_allocated > 0 && (
                        <div className="flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5 text-slate-500" />
                          <span>Budget: ${p.budget_allocated.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1 ml-auto text-slate-500">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Created {new Date(p.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-900/60 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
