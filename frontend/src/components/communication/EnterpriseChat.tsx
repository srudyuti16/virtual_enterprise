import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Bot,
  Hash,
  Check,
  CheckCheck,
  Building,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { communicationApi } from '../../api/communicationApi';
import { agentApi } from '../../api/agentApi';
import { AgentMessage, MessageScope } from '../../types/communication';
import { AgentSummary } from '../../types/agent';
import { Avatar, Button, EmptyState } from '../ui';
import { getAgentStatusMeta } from '../../utils/status';
import { toast } from '../../stores/useToastStore';

interface ChatDepartment {
  id: string;
  name: string;
  code: string;
}

interface EnterpriseChatProps {
  enterpriseId: string;
  enterpriseName: string;
  initialTargetAgentId?: string | null;
}

export const EnterpriseChat: React.FC<EnterpriseChatProps> = ({
  enterpriseId,
  enterpriseName,
  initialTargetAgentId = null,
}) => {
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [departments, setDepartments] = useState<ChatDepartment[]>([]);
  const [selectedScope, setSelectedScope] = useState<MessageScope>('DIRECT');
  const [selectedAgent, setSelectedAgent] = useState<AgentSummary | null>(null);
  const [selectedDept, setSelectedDept] = useState<ChatDepartment | null>(null);

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadParticipants();
  }, [enterpriseId, initialTargetAgentId]);

  const loadParticipants = async () => {
    try {
      const agentList = await agentApi.listAgents(enterpriseId);
      setAgents(agentList);

      const deptMap = new Map<string, ChatDepartment>();
      for (const ag of agentList) {
        if (ag.department_id && !deptMap.has(ag.department_id)) {
          deptMap.set(ag.department_id, {
            id: ag.department_id,
            name: ag.department_name || ag.department_code,
            code: ag.department_code,
          });
        }
      }
      const deptList = Array.from(deptMap.values());
      setDepartments(deptList);

      if (initialTargetAgentId) {
        const target = agentList.find((a) => a.id === initialTargetAgentId);
        if (target) {
          setSelectedScope('DIRECT');
          setSelectedAgent(target);
          setSelectedDept(null);
          return;
        }
      }

      if (agentList.length > 0 && !selectedAgent && !selectedDept) {
        setSelectedAgent(agentList[0]);
      }
    } catch (err) {
      console.error('Failed to load chat participants:', err);
    }
  };

  useEffect(() => {
    loadMessages();
  }, [enterpriseId, selectedScope, selectedAgent?.id, selectedDept?.id]);

  const loadMessages = async () => {
    if (
      (selectedScope === 'DIRECT' && !selectedAgent) ||
      (selectedScope === 'DEPARTMENT' && !selectedDept)
    ) {
      setMessages([]);
      return;
    }
    setIsLoading(true);
    try {
      let msgs: AgentMessage[] = [];
      if (selectedScope === 'DIRECT' && selectedAgent) {
        msgs = await communicationApi.listDirectMessages(enterpriseId, selectedAgent.id);
      } else if (selectedScope === 'DEPARTMENT' && selectedDept) {
        msgs = await communicationApi.listChannelMessages(enterpriseId, {
          scope: 'DEPARTMENT',
          departmentId: selectedDept.id,
        });
      }
      setMessages(msgs);

      const unreadIds = msgs.filter((m) => !m.is_read).map((m) => m.id);
      if (unreadIds.length > 0) {
        await communicationApi.markMessagesRead(enterpriseId, unreadIds);
      }
    } catch (err) {
      console.error('Failed to load messages:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || isSending) return;

    const content = inputText.trim();
    setInputText('');
    setIsSending(true);

    try {
      if (selectedScope === 'DIRECT' && selectedAgent) {
        const newMsg = await communicationApi.sendMessage(enterpriseId, {
          scope: 'DIRECT',
          recipient_type: 'AGENT',
          recipient_id: selectedAgent.id,
          content,
        });
        setMessages((prev) => [...prev, newMsg]);
      } else if (selectedScope === 'DEPARTMENT' && selectedDept) {
        const newMsg = await communicationApi.sendMessage(enterpriseId, {
          scope: 'DEPARTMENT',
          department_id: selectedDept.id,
          content,
        });
        setMessages((prev) => [...prev, newMsg]);
      }
    } catch (err: any) {
      toast.error('Failed to deliver message', err?.response?.data?.detail || err.message);
    } finally {
      setIsSending(false);
    }
  };

  const filteredAgents = agents.filter(
    (a) =>
      a.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.callsign.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.role_title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-4 animate-fadeIn">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          Enterprise Communications
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Isolated channels for founder-to-agent directives, departmental coordination, and task collaboration.
        </p>
      </div>

      <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-card flex flex-col md:flex-row h-[calc(100vh-200px)] min-h-[560px]">
        {/* Left Directory Sidebar */}
        <div className="w-full md:w-72 lg:w-80 border-b md:border-b-0 md:border-r border-slate-200/80 bg-[#F9FAFB] flex flex-col max-h-64 md:max-h-full">
          <div className="p-3.5 border-b border-slate-200/80 flex items-center justify-between bg-white">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
              <h3 className="text-xs font-bold text-slate-900 truncate">{enterpriseName} Channels</h3>
            </div>
            <button
              type="button"
              onClick={loadMessages}
              title="Refresh thread"
              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />
            </button>
          </div>

          <div className="p-3 border-b border-slate-200/70 bg-white">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search agents or roles..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            {/* Department Channels */}
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1.5 flex items-center gap-1.5">
                <Building className="w-3 h-3" />
                Department Channels
              </div>
              <div className="space-y-0.5">
                {departments.map((dept) => {
                  const isActive = selectedScope === 'DEPARTMENT' && selectedDept?.id === dept.id;
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => {
                        setSelectedScope('DEPARTMENT');
                        setSelectedDept(dept);
                        setSelectedAgent(null);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center gap-2 transition-colors ${
                        isActive
                          ? 'bg-white text-indigo-700 border border-slate-200/80 font-semibold shadow-xs'
                          : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900 font-medium border border-transparent'
                      }`}
                    >
                      <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{dept.name}</span>
                    </button>
                  );
                })}
                {departments.length === 0 && (
                  <div className="px-3 py-2 text-[11px] text-slate-400">
                    No active department channels.
                  </div>
                )}
              </div>
            </div>

            {/* Direct Messages */}
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1.5 flex items-center gap-1.5">
                <Bot className="w-3 h-3" />
                Direct Messages ({filteredAgents.length})
              </div>
              <div className="space-y-0.5">
                {filteredAgents.map((agent) => {
                  const isActive = selectedScope === 'DIRECT' && selectedAgent?.id === agent.id;
                  const meta = getAgentStatusMeta(agent.status);
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => {
                        setSelectedScope('DIRECT');
                        setSelectedAgent(agent);
                        setSelectedDept(null);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center gap-2.5 transition-colors ${
                        isActive
                          ? 'bg-white text-indigo-700 border border-slate-200/80 font-semibold shadow-xs'
                          : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900 border border-transparent'
                      }`}
                    >
                      <Avatar name={agent.name} status={agent.status} size="xs" />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 truncate">{agent.name}</div>
                        <div className="text-[10px] text-slate-500 truncate">{agent.role_title}</div>
                      </div>
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotColor}`} />
                    </button>
                  );
                })}
                {filteredAgents.length === 0 && (
                  <div className="px-3 py-2 text-[11px] text-slate-400">
                    No AI employees found.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Main Conversation Panel */}
        <div className="flex-1 flex flex-col bg-white min-w-0">
          {/* Header */}
          <div className="px-6 py-3.5 border-b border-slate-200/80 bg-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {selectedScope === 'DIRECT' && selectedAgent ? (
                <>
                  <Avatar
                    name={selectedAgent.name}
                    status={selectedAgent.status}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span className="truncate">{selectedAgent.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 font-mono">
                        {selectedAgent.callsign}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 truncate">{selectedAgent.role_title}</div>
                  </div>
                </>
              ) : selectedScope === 'DEPARTMENT' && selectedDept ? (
                <>
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0">
                    <Hash className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">#{selectedDept.name}</div>
                    <div className="text-xs text-slate-500">Department Broadcast Channel</div>
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-500">Select an AI employee or department channel</div>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              Enterprise Isolated
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 bg-[#F8FAFC]/60">
            {isLoading ? (
              <div className="flex items-center justify-center h-full text-slate-500 text-xs gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                Loading conversation history...
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <EmptyState
                  compact
                  icon={<MessageSquare className="w-6 h-6" />}
                  title="Start this conversation"
                  description="Send executive directives, request status reports, or collaborate on tasks directly with your AI employee."
                  className="max-w-md border-dashed shadow-none bg-white/80"
                />
              </div>
            ) : (
              messages.map((msg) => {
                const isFounder = msg.sender_type === 'CEO';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 max-w-[82%] ${
                      isFounder ? 'ml-auto flex-row-reverse' : 'mr-auto'
                    }`}
                  >
                    <Avatar
                      name={isFounder ? 'Founder' : msg.sender_name || 'Agent'}
                      size="sm"
                    />
                    <div>
                      <div
                        className={`flex items-center gap-2 mb-1 ${
                          isFounder ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <span className="text-xs font-semibold text-slate-700">
                          {isFounder ? 'Founder (You)' : msg.sender_name || 'Agent'}
                        </span>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div
                        className={`p-3.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                          isFounder
                            ? 'bg-indigo-600 text-white rounded-tr-sm'
                            : 'bg-white text-slate-900 border border-slate-200/90 rounded-tl-sm'
                        }`}
                      >
                        {msg.content}
                      </div>
                      {isFounder && (
                        <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-400">
                          {msg.is_read ? (
                            <>
                              <CheckCheck className="w-3 h-3 text-indigo-600" />
                              <span>Read</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3 h-3 text-slate-400" />
                              <span>Delivered</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-200/80 bg-white">
            <div className="flex items-end gap-2.5">
              <textarea
                rows={2}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={`Message ${
                  selectedScope === 'DIRECT' && selectedAgent
                    ? selectedAgent.name
                    : selectedScope === 'DEPARTMENT' && selectedDept
                    ? `#${selectedDept.name}`
                    : 'workspace'
                }...`}
                className="flex-1 p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white resize-none transition-all"
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={isSending}
                disabled={!inputText.trim() || (!selectedAgent && !selectedDept)}
                leftIcon={<Send className="w-3.5 h-3.5" />}
              >
                Send
              </Button>
            </div>
            <div className="text-[10px] text-slate-400 mt-1.5 px-1">
              Press Enter to send, Shift + Enter for new line
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
