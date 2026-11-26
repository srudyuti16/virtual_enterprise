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

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL');
  const [selectedAgentId, setSelectedAgentId] = useState<string>('ALL');

  // Create Memory Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newType, setNewType] = useState<MemoryType>('SEMANTIC');
  const [newLevel, setNewLevel] = useState<MemoryAccessLevel>('OPERATIONAL');
  const [newImportance, setNewImportance] = useState(3.0);
  const [newTags, setNewTags] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      loadMemories();
    } catch (err) {
      console.error('Failed to create memory:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMemory = async (memoryId: string) => {
    if (!window.confirm('Are you sure you want to delete this memory record?')) return;
    try {
      await memoryApi.deleteMemory(enterpriseId, memoryId);
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
    } catch (err) {
      console.error('Failed to delete memory:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-100 border border-purple-200 flex items-center justify-center text-purple-700">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                Persistent Agent Memory
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-mono">
                  {memories.length} Records
                </span>
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {enterpriseName} working scratchpad state, episodic task learnings, and enterprise semantic knowledge.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadMemories}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold flex items-center gap-2 transition-all shadow-md shadow-purple-600/20"
          >
            <Plus className="w-4 h-4" />
            Add Enterprise Memory
          </button>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-4">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Contextual search across memory tokens & tags..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadMemories()}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white"
          />
        </div>

        {/* Memory Type Filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-600 font-medium">Type:</span>
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-purple-600 focus:bg-white"
          >
            <option value="ALL">All Types</option>
            <option value="WORKING">Working (Scratchpad)</option>
            <option value="EPISODIC">Episodic (Task Episodes)</option>
            <option value="SEMANTIC">Semantic (Knowledge / Policy)</option>
          </select>
        </div>

        {/* Access Level Filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-600 font-medium">Access:</span>
          <select
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-purple-600 focus:bg-white"
          >
            <option value="ALL">All Levels</option>
            <option value="OPERATIONAL">Operational</option>
            <option value="MANAGERIAL">Managerial</option>
            <option value="EXECUTIVE">Executive</option>
          </select>
        </div>

        {/* Agent Filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-600 font-medium">Agent:</span>
          <select
            value={selectedAgentId}
            onChange={(e) => setSelectedAgentId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-purple-600 focus:bg-white max-w-[160px]"
          >
            <option value="ALL">All Agents / Shared</option>
            {agents.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.name} ({ag.callsign})
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={loadMemories}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl border border-slate-200 transition-all"
        >
          Apply Filters
        </button>
      </div>

      {/* Memory Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <div className="col-span-full py-16 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-purple-600" />
            Contextually retrieving memories...
          </div>
        ) : memories.length === 0 ? (
          <div className="col-span-full py-16 text-center text-slate-400">
            <Brain className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">No memory records found</p>
            <p className="text-xs text-slate-500 mt-1">
              Add persistent semantic guidelines or execute multi-agent workflows to build episodic memory.
            </p>
          </div>
        ) : (
          memories.map((mem) => {
            const isWorking = mem.memory_type === 'WORKING';
            const isEpisodic = mem.memory_type === 'EPISODIC';
            const isSemantic = mem.memory_type === 'SEMANTIC';

            return (
              <div
                key={mem.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-all group"
              >
                <div>
                  {/* Top Badges */}
                  <div className="flex items-center justify-between mb-3">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider flex items-center gap-1 ${
                        isWorking
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : isEpisodic
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-purple-50 text-purple-700 border-purple-200'
                      }`}
                    >
                      {isWorking && <Layers className="w-2.5 h-2.5" />}
                      {isEpisodic && <History className="w-2.5 h-2.5" />}
                      {isSemantic && <BookOpen className="w-2.5 h-2.5" />}
                      {mem.memory_type}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1">
                        <Shield className="w-2.5 h-2.5 text-slate-500" />
                        {mem.access_level}
                      </span>
                      <button
                        onClick={() => handleDeleteMemory(mem.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-600 transition-all rounded"
                        title="Delete memory"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title & Content */}
                  <h3 className="text-sm font-bold text-slate-900 mb-2 line-clamp-1">{mem.title}</h3>
                  <p className="text-xs text-slate-700 leading-relaxed line-clamp-4 whitespace-pre-line mb-4 font-mono bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    {mem.content}
                  </p>
                </div>

                {/* Footer Metadata */}
                <div>
                  {/* Tags */}
                  {mem.context_tags && mem.context_tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {mem.context_tags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1"
                        >
                          <Tag className="w-2.5 h-2.5 text-slate-500" />
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                    <div className="flex items-center gap-1 text-amber-500 font-medium">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      <span>{mem.importance_score.toFixed(1)}</span>
                    </div>

                    {mem.relevance_score !== undefined && (
                      <div className="text-[10px] font-mono text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200">
                        Score: {mem.relevance_score}
                      </div>
                    )}

                    <div className="flex items-center gap-1 text-slate-500">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(mem.updated_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal: Create Enterprise Memory */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 shadow-2xl animate-scaleUp">
            <h3 className="text-base font-bold text-slate-900 mb-1">Add Enterprise Knowledge Memory</h3>
            <p className="text-xs text-slate-600 mb-4">
              Inject permanent policies, company standards, or core guidelines accessible across agent executions.
            </p>

            <form onSubmit={handleCreateMemory} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SOC2 Compliance Logging Policy"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Memory Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as MemoryType)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-purple-600 focus:bg-white"
                  >
                    <option value="SEMANTIC">Semantic (Knowledge)</option>
                    <option value="EPISODIC">Episodic (Historical)</option>
                    <option value="WORKING">Working (Scratchpad)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Access Level</label>
                  <select
                    value={newLevel}
                    onChange={(e) => setNewLevel(e.target.value as MemoryAccessLevel)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-purple-600 focus:bg-white"
                  >
                    <option value="OPERATIONAL">Operational (All Agents)</option>
                    <option value="MANAGERIAL">Managerial (Leads/Managers)</option>
                    <option value="EXECUTIVE">Executive (C-Suite Only)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Importance Benchmark (0.0 - 5.0)
                </label>
                <input
                  type="number"
                  min="0"
                  max="5"
                  step="0.5"
                  value={newImportance}
                  onChange={(e) => setNewImportance(parseFloat(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Context Tags (comma-separated)
                </label>
                <input
                  type="text"
                  placeholder="security, audit, encryption, compliance"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Content & Instructions</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Detail the exact guidelines, standards, or facts agents should observe..."
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  className="w-full p-3 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50 transition-all shadow-md shadow-purple-600/20"
                >
                  {isSubmitting ? 'Saving...' : 'Save Knowledge'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
