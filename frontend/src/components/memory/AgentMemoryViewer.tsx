import React, { useState, useEffect } from 'react';
import {
  Brain,
  Search,
  Plus,
  Tag,
  Star,
  Shield,
  Clock,
  RefreshCw,
  Trash2,
  Layers,
  BookOpen,
  History,
} from 'lucide-react';
import { memoryApi } from '../../api/memoryApi';
import { agentApi } from '../../api/agentApi';
import { AgentMemory, MemoryAccessLevel, MemoryType } from '../../types/memory';
import { AgentSummary } from '../../types/agent';
import {
  Badge,
  Button,
  Card,
  CardSkeleton,
  ConfirmDialog,
  EmptyState,
  Modal,
} from '../ui';
import { toast } from '../../stores/useToastStore';

interface AgentMemoryViewerProps {
  enterpriseId: string;
  enterpriseName: string;
}

export const AgentMemoryViewer: React.FC<AgentMemoryViewerProps> = ({
  enterpriseId,
  enterpriseName,
}) => {
  const [memories, setMemories] = useState<AgentMemory[]>([]);
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL');
  const [selectedAgentId, setSelectedAgentId] = useState<string>('ALL');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newType, setNewType] = useState<MemoryType>('SEMANTIC');
  const [newLevel, setNewLevel] = useState<MemoryAccessLevel>('OPERATIONAL');
  const [newImportance, setNewImportance] = useState(3.0);
  const [newTags, setNewTags] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadAgents();
    loadMemories();
  }, [enterpriseId]);

  const loadAgents = async () => {
    try {
      const list = await agentApi.listAgents(enterpriseId);
      setAgents(list);
    } catch (err) {
      console.error('Failed to load agents for memory filter:', err);
    }
  };

  const loadMemories = async () => {
    setIsLoading(true);
    try {
      const results = await memoryApi.retrieveMemories(enterpriseId, {
        query: searchQuery || undefined,
        memory_type: selectedType !== 'ALL' ? (selectedType as MemoryType) : undefined,
        agent_id: selectedAgentId !== 'ALL' ? selectedAgentId : undefined,
        max_access_level: selectedLevel !== 'ALL' ? (selectedLevel as MemoryAccessLevel) : undefined,
        limit: 50,
      });
      setMemories(results);
    } catch (err) {
      console.error('Failed to retrieve memories:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;

    setIsSubmitting(true);
    try {
      const tags = newTags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);

      await memoryApi.createMemory(enterpriseId, {
        title: newTitle.trim(),
        content: newContent.trim(),
        memory_type: newType,
        access_level: newLevel,
        importance_score: Number(newImportance),
        context_tags: tags,
      });

      setIsCreateOpen(false);
      setNewTitle('');
      setNewContent('');
      setNewTags('');
      toast.success('Enterprise memory saved');
      loadMemories();
    } catch (err) {
      toast.error('Failed to save memory record');
      console.error('Failed to create memory:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await memoryApi.deleteMemory(enterpriseId, deleteTargetId);
      setMemories((prev) => prev.filter((m) => m.id !== deleteTargetId));
      setDeleteTargetId(null);
      toast.info('Memory record deleted');
    } catch (err) {
      toast.error('Failed to delete memory');
      console.error('Failed to delete memory:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            Cognitive Memory Vault
            <Badge tone="indigo">{memories.length} Records</Badge>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {enterpriseName} working state, episodic learnings, and persistent enterprise policies.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadMemories}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setIsCreateOpen(true)}
          >
            Add Knowledge
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card padding="sm" className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Contextual search across memory content & tags..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadMemories()}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
          />
        </div>

        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-indigo-500 font-medium"
        >
          <option value="ALL">All Types</option>
          <option value="WORKING">Working</option>
          <option value="EPISODIC">Episodic</option>
          <option value="SEMANTIC">Semantic</option>
        </select>

        <select
          value={selectedLevel}
          onChange={(e) => setSelectedLevel(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-indigo-500 font-medium"
        >
          <option value="ALL">All Access</option>
          <option value="OPERATIONAL">Operational</option>
          <option value="MANAGERIAL">Managerial</option>
          <option value="EXECUTIVE">Executive</option>
        </select>

        <select
          value={selectedAgentId}
          onChange={(e) => setSelectedAgentId(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-indigo-500 max-w-[160px] font-medium"
        >
          <option value="ALL">All Agents</option>
          {agents.map((ag) => (
            <option key={ag.id} value={ag.id}>
              {ag.name} ({ag.callsign})
            </option>
          ))}
        </select>

        <Button variant="secondary" size="sm" onClick={loadMemories}>
          Apply
        </Button>
      </Card>

      {/* Memory Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : memories.length === 0 ? (
        <EmptyState
          icon={<Brain className="w-6 h-6" />}
          title="No cognitive memory records found"
          description="Add semantic enterprise policies or execute multi-agent workflows to populate episodic learnings."
          primaryAction={{
            label: 'Add Enterprise Knowledge',
            icon: <Plus className="w-4 h-4" />,
            onClick: () => setIsCreateOpen(true),
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {memories.map((mem) => {
            const isWorking = mem.memory_type === 'WORKING';
            const isEpisodic = mem.memory_type === 'EPISODIC';

            return (
              <Card key={mem.id} className="flex flex-col justify-between group">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <Badge tone={isWorking ? 'warning' : isEpisodic ? 'blue' : 'indigo'}>
                      <span className="mr-1 inline-flex">
                        {isWorking ? (
                          <Layers className="w-3 h-3" />
                        ) : isEpisodic ? (
                          <History className="w-3 h-3" />
                        ) : (
                          <BookOpen className="w-3 h-3" />
                        )}
                      </span>
                      {mem.memory_type}
                    </Badge>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1 font-medium">
                        <Shield className="w-2.5 h-2.5 text-slate-400" />
                        {mem.access_level}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(mem.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 transition-all rounded"
                        title="Delete memory"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 mb-2 line-clamp-1">
                    {mem.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-4 whitespace-pre-line mb-4 font-mono bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                    {mem.content}
                  </p>
                </div>

                <div>
                  {mem.context_tags && mem.context_tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {mem.context_tags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80 flex items-center gap-1"
                        >
                          <Tag className="w-2.5 h-2.5 text-slate-400" />
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <div className="flex items-center gap-1 text-amber-500 font-semibold tabular-nums">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      <span>{mem.importance_score.toFixed(1)}</span>
                    </div>

                    {mem.relevance_score !== undefined && (
                      <Badge tone="indigo">Score: {mem.relevance_score}</Badge>
                    )}

                    <div className="flex items-center gap-1 text-slate-400 tabular-nums">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(mem.updated_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Memory Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        maxWidth="lg"
        title="Add Enterprise Knowledge Memory"
        subtitle="Inject persistent standards or operational guidelines accessible across agent workflows."
        icon={<Brain className="w-4 h-4 text-indigo-600" />}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={isSubmitting}
              onClick={handleCreateMemory}
            >
              Save Knowledge
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateMemory} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Title</label>
            <input
              type="text"
              required
              placeholder="e.g. SOC2 Compliance Logging Policy"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Memory Type
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as MemoryType)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-indigo-500 focus:bg-white"
              >
                <option value="SEMANTIC">Semantic (Knowledge)</option>
                <option value="EPISODIC">Episodic (Historical)</option>
                <option value="WORKING">Working (Scratchpad)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Access Level
              </label>
              <select
                value={newLevel}
                onChange={(e) => setNewLevel(e.target.value as MemoryAccessLevel)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-indigo-500 focus:bg-white"
              >
                <option value="OPERATIONAL">Operational (All Agents)</option>
                <option value="MANAGERIAL">Managerial (Leads/Managers)</option>
                <option value="EXECUTIVE">Executive (C-Suite Only)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Importance (0.0 – 5.0)
              </label>
              <input
                type="number"
                min="0"
                max="5"
                step="0.5"
                value={newImportance}
                onChange={(e) => setNewImportance(parseFloat(e.target.value))}
                className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Context Tags
              </label>
              <input
                type="text"
                placeholder="security, audit, compliance"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Content & Guidelines
            </label>
            <textarea
              rows={4}
              required
              placeholder="Detail the exact guidelines, policies, or facts agents should follow..."
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={handleConfirmDelete}
        loading={isDeleting}
        title="Delete Memory Record?"
        description="Agents will no longer retrieve this context during multi-agent reasoning."
        confirmLabel="Delete Record"
        variant="danger"
      />
    </div>
  );
};
