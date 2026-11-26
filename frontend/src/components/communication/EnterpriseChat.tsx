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

interface ChatDepartment {
  id: string;
  name: string;
  code: string;
}

interface EnterpriseChatProps {
  enterpriseId: string;
  enterpriseName: string;
}

export const EnterpriseChat: React.FC<EnterpriseChatProps> = ({
  enterpriseId,
  enterpriseName,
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

  // Load agents and derive active departments
  useEffect(() => {
    loadParticipants();
  }, [enterpriseId]);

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

      if (agentList.length > 0 && !selectedAgent) {
        setSelectedAgent(agentList[0]);
      }
    } catch (err) {
      console.error('Failed to load chat participants:', err);
    }
  };

  // Load messages when target selection changes
  useEffect(() => {
    loadMessages();
  }, [enterpriseId, selectedScope, selectedAgent?.id, selectedDept?.id]);

  const loadMessages = async () => {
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

      // Auto mark unread messages as read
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
    } catch (err) {
      console.error('Failed to send message:', err);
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
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl flex h-[700px]">
      {/* Left Sidebar: Channels & Direct Messages */}
      <div className="w-80 border-r border-slate-200 bg-slate-50 flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 truncate">{enterpriseName} Comms</h3>
          </div>
          <button
            onClick={loadMessages}
            title="Refresh messages"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Search */}
        <div className="p-3 border-b border-slate-200 bg-white">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search agents or roles..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white"
            />
          </div>
        </div>

        {/* Directory List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Department Channels */}
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2 mb-2 flex items-center gap-1.5">
              <Building className="w-3 h-3" />
              Department Channels
            </div>
            <div className="space-y-1">
              {departments.map((dept) => (
                <button
                  key={dept.id}
                  onClick={() => {
                    setSelectedScope('DEPARTMENT');
                    setSelectedDept(dept);
                    setSelectedAgent(null);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition-all ${
                    selectedScope === 'DEPARTMENT' && selectedDept?.id === dept.id
                      ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Hash className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{dept.name}</span>
                </button>
              ))}
              {departments.length === 0 && (
                <div className="px-3 py-2 text-[11px] text-slate-400 italic">No departments active.</div>
              )}
            </div>
          </div>

          {/* AI Employees Direct Messages */}
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2 mb-2 flex items-center gap-1.5">
              <Bot className="w-3 h-3" />
              AI Employees ({filteredAgents.length})
            </div>
            <div className="space-y-1">
              {filteredAgents.map((agent) => (
                <button
                  key={agent.id}
                  onClick={() => {
                    setSelectedScope('DIRECT');
                    setSelectedAgent(agent);
                    setSelectedDept(null);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center gap-2.5 transition-all ${
                    selectedScope === 'DIRECT' && selectedAgent?.id === agent.id
                      ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <div className="w-7 h-7 rounded-lg bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 font-bold text-[11px] shrink-0">
                    {agent.callsign.substring(0, 2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate">{agent.name}</div>
                    <div className="text-[10px] text-slate-500 truncate">{agent.role_title}</div>
                  </div>
                  <div
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      agent.status === 'IDLE'
                        ? 'bg-emerald-500'
                        : agent.status === 'REASONING' || agent.status === 'EXECUTING_TOOL'
                        ? 'bg-amber-500 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  />
                </button>
              ))}
              {filteredAgents.length === 0 && (
                <div className="px-3 py-2 text-[11px] text-slate-400 italic">No agents found.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Message Panel */}
      <div className="flex-1 flex flex-col bg-white">
        {/* Channel / DM Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            {selectedScope === 'DIRECT' && selectedAgent ? (
              <>
                <div className="w-9 h-9 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 font-bold text-xs">
                  {selectedAgent.callsign.substring(0, 2)}
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    {selectedAgent.name}
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono">
                      {selectedAgent.callsign}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">{selectedAgent.role_title}</div>
                </div>
              </>
            ) : selectedScope === 'DEPARTMENT' && selectedDept ? (
              <>
                <div className="w-9 h-9 rounded-xl bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-700">
                  <Hash className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">#{selectedDept.name}</div>
                  <div className="text-xs text-slate-500">Department Broadcast Channel</div>
                </div>
              </>
            ) : (
              <div className="text-sm text-slate-500">Select a conversation or channel</div>
            )}
          </div>
          <div className="text-xs text-slate-500 font-mono flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            Isolated Enterprise Comms
          </div>
        </div>

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/50">
          {isLoading ? (
            <div className="flex items-center justify-center h-full text-slate-500 text-xs gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
              Loading communication history...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-slate-400">
              <MessageSquare className="w-10 h-10 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">No messages yet in this conversation</p>
              <p className="text-xs text-slate-500 max-w-sm mt-1">
                Send instructions, query agent memory, or collaborate directly with your AI workforce.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isFounder = msg.sender_type === 'CEO';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 max-w-[80%] ${
                    isFounder ? 'ml-auto flex-row-reverse' : 'mr-auto'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                      isFounder
                        ? 'bg-amber-100 border border-amber-200 text-amber-800'
                        : 'bg-blue-100 border border-blue-200 text-blue-700'
                    }`}
                  >
                    {isFounder ? 'CEO' : msg.sender_name?.substring(0, 2) || 'AG'}
                  </div>
                  <div>
                    <div
                      className={`flex items-center gap-2 mb-1 ${
                        isFounder ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span className="text-xs font-semibold text-slate-700">
                        {isFounder ? 'Founder (You)' : msg.sender_name || 'Agent'}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div
                      className={`p-3.5 rounded-2xl text-xs leading-relaxed shadow-sm ${
                        isFounder
                          ? 'bg-blue-600 text-white rounded-tr-none'
                          : 'bg-white text-slate-900 border border-slate-200 rounded-tl-none'
                      }`}
                    >
                      {msg.content}
                    </div>
                    {isFounder && (
                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-400">
                        {msg.is_read ? (
                          <>
                            <CheckCheck className="w-3 h-3 text-blue-600" />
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

        {/* Message Input Form */}
        <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-200 bg-white">
          <div className="flex items-center gap-2">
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
                  : 'team'
              }...`}
              className="flex-1 p-3 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white resize-none shadow-sm"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isSending}
              className="p-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl transition-all shadow-md shadow-blue-500/20 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <div className="text-[10px] text-slate-500 mt-1.5 px-1">
            Press <kbd className="px-1 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">Enter</kbd> to send, <kbd className="px-1 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">Shift + Enter</kbd> for newline
          </div>
        </form>
      </div>
    </div>
  );
};
