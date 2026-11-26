import React, { useEffect, useRef, useState, useMemo } from 'react';
import Phaser from 'phaser';
import {
  Building2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCw,
  User,
  AlertCircle,
  ArrowRight,
  MessageSquare,
  Wifi,
  WifiOff,
  Search,
  Activity,
  PanelLeft,
  X,
  Briefcase,
} from 'lucide-react';
import { HQAgentLocation, HQRoom, VirtualHQStateResponse } from '../../types/virtualHq';
import { virtualHqApi } from '../../api/virtualHqApi';
import { createHQGame } from '../../virtualHQ/HQGame';
import { HQScene } from '../../virtualHQ/HQScene';
import { useEnterpriseRealtime } from '../../realtime/useEnterpriseRealtime';
import { Avatar, Badge, Button, EmptyState } from '../ui';
import { getAgentStatusMeta, getDepartmentAccent } from '../../utils/status';
import { toast } from '../../stores/useToastStore';

interface VirtualHQViewerProps {
  enterpriseId: string;
  enterpriseName?: string;
  onOpenTaskModal?: (taskId: string) => void;
  onSendMessageToAgent?: (agentId: string, agentName: string) => void;
}

interface HQFeedItem {
  id: string;
  text: string;
  timestamp: string;
}

export const VirtualHQViewer: React.FC<VirtualHQViewerProps> = ({
  enterpriseId,
  enterpriseName,
  onOpenTaskModal,
  onSendMessageToAgent,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<HQScene | null>(null);

  const [hqState, setHqState] = useState<VirtualHQStateResponse | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<HQAgentLocation | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<HQRoom | null>(null);
  const [hoveredAgent, setHoveredAgent] = useState<HQAgentLocation | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Studio controls
  const [agentSearch, setAgentSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [liveFeed, setLiveFeed] = useState<HQFeedItem[]>([]);

  const { status: realtimeStatus, on: onRealtimeEvent } = useEnterpriseRealtime(enterpriseId);

  const pushFeed = (text: string) => {
    setLiveFeed((prev) => [
      { id: `${Date.now()}-${Math.random()}`, text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
      ...prev.slice(0, 14),
    ]);
  };

  useEffect(() => {
    const unsubStatus = onRealtimeEvent('AGENT_STATUS_CHANGED', (event) => {
      const { agent_id, new_status } = event.payload;
      setHqState((prev) => {
        if (!prev) return prev;
        const target = prev.agents.find((a) => a.agent_id === agent_id);
        if (target) pushFeed(`${target.callsign} status → ${new_status}`);
        const updatedAgents = prev.agents.map((a) =>
          a.agent_id === agent_id ? { ...a, status: new_status } : a
        );
        const nextState = { ...prev, agents: updatedAgents };
        sceneRef.current?.updateHQData(nextState);
        return nextState;
      });

      setSelectedAgent((prev) =>
        prev && prev.agent_id === agent_id ? { ...prev, status: new_status } : prev
      );
    });

    const unsubMove = onRealtimeEvent('AGENT_MOVED', (event) => {
      const { agent_id, target_room_id, target_grid_x, target_grid_y } = event.payload;
      if (sceneRef.current) {
        sceneRef.current.animateAgentMovement(agent_id, target_grid_x, target_grid_y);
      }
      setHqState((prev) => {
        if (!prev) return prev;
        const target = prev.agents.find((a) => a.agent_id === agent_id);
        if (target) pushFeed(`${target.callsign} relocated`);
        const updatedAgents = prev.agents.map((a) =>
          a.agent_id === agent_id
            ? { ...a, room_id: target_room_id, grid_x: target_grid_x, grid_y: target_grid_y }
            : a
        );
        return { ...prev, agents: updatedAgents };
      });
      setSelectedAgent((prev) =>
        prev && prev.agent_id === agent_id
          ? { ...prev, room_id: target_room_id, grid_x: target_grid_x, grid_y: target_grid_y }
          : prev
      );
    });

    const unsubTask = onRealtimeEvent('TASK_STATUS_CHANGED', (event) => {
      const { task_id, title, new_status, assigned_agent_id } = event.payload;
      if (assigned_agent_id) {
        pushFeed(`Task "${title}" → ${new_status}`);
        setHqState((prev) => {
          if (!prev) return prev;
          const updatedAgents = prev.agents.map((a) =>
            a.agent_id === assigned_agent_id
              ? { ...a, current_task_id: task_id, current_task_title: title, current_task_status: new_status }
              : a
          );
          return { ...prev, agents: updatedAgents };
        });
        setSelectedAgent((prev) =>
          prev && prev.agent_id === assigned_agent_id
            ? { ...prev, current_task_id: task_id, current_task_title: title, current_task_status: new_status }
            : prev
        );
      }
    });

    return () => {
      unsubStatus();
      unsubMove();
      unsubTask();
    };
  }, [enterpriseId, onRealtimeEvent]);

  const fetchHQData = async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const data = await virtualHqApi.getHQState(enterpriseId);
      setHqState(data);

      if (sceneRef.current) {
        sceneRef.current.updateHQData(data);
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load Virtual Headquarters state.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchHQData();
  }, [enterpriseId]);

  useEffect(() => {
    if (!containerRef.current || !hqState || gameRef.current) return;

    const game = createHQGame({
      parent: containerRef.current,
      hqData: hqState,
      callbacks: {
        onAgentSelected: (agent) => {
          setSelectedAgent(agent);
          setSelectedRoom(null);
        },
        onRoomSelected: (room) => {
          setSelectedRoom(room);
          setSelectedAgent(null);
        },
        onHoverAgent: (agent) => {
          setHoveredAgent(agent);
        },
        onReady: () => {
          sceneRef.current = game.scene.getScene('HQScene') as HQScene;
        },
      },
    });

    gameRef.current = game;

    return () => {
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
        sceneRef.current = null;
      }
    };
  }, [hqState]);

  const handleZoomIn = () => sceneRef.current?.zoomIn();
  const handleZoomOut = () => sceneRef.current?.zoomOut();
  const handleResetView = () => sceneRef.current?.resetView();

  const handleQuickJumpRoom = (roomId: string) => {
    sceneRef.current?.focusRoom(roomId, true);
    const room = hqState?.rooms.find((r) => r.id === roomId);
    if (room) {
      setSelectedRoom(room);
      setSelectedAgent(null);
    }
  };

  const handleSelectAgentFromList = (agent: HQAgentLocation) => {
    setSelectedAgent(agent);
    setSelectedRoom(null);
    if (agent.room_id) {
      sceneRef.current?.focusRoom(agent.room_id, true);
    }
  };

  const handleSummonToBoardroom = async (agent: HQAgentLocation) => {
    try {
      setActionNotice(`Summoning ${agent.callsign} to Executive Boardroom...`);
      const resp = await virtualHqApi.moveAgent(enterpriseId, agent.agent_id, 'room_boardroom');
      sceneRef.current?.animateAgentMovement(
        agent.agent_id,
        resp.target_grid_x,
        resp.target_grid_y,
        () => {
          setActionNotice(`${agent.callsign} arrived in Executive Boardroom.`);
          pushFeed(`${agent.callsign} summoned to Executive Boardroom`);
          toast.success(`${agent.callsign} moved to Boardroom`);
          setTimeout(() => setActionNotice(null), 3000);
        }
      );
      setSelectedAgent((prev) =>
        prev && prev.agent_id === agent.agent_id
          ? { ...prev, room_id: 'room_boardroom', grid_x: resp.target_grid_x, grid_y: resp.target_grid_y }
          : prev
      );
    } catch (err: any) {
      setActionNotice(null);
      toast.error('Failed to summon agent', err.message);
    }
  };

  const handleReturnToDesk = async (agent: HQAgentLocation) => {
    try {
      const targetRoom = agent.department_code
        ? `room_dept_${agent.department_code.toLowerCase()}`
        : 'room_central_plaza';
      setActionNotice(`Commanding ${agent.callsign} to return to workstation...`);
      const resp = await virtualHqApi.moveAgent(enterpriseId, agent.agent_id, targetRoom);
      sceneRef.current?.animateAgentMovement(
        agent.agent_id,
        resp.target_grid_x,
        resp.target_grid_y,
        () => {
          setActionNotice(`${agent.callsign} returned to workstation.`);
          pushFeed(`${agent.callsign} returned to desk`);
          toast.success(`${agent.callsign} returned to desk`);
          setTimeout(() => setActionNotice(null), 3000);
        }
      );
      setSelectedAgent((prev) =>
        prev && prev.agent_id === agent.agent_id
          ? { ...prev, room_id: targetRoom, grid_x: resp.target_grid_x, grid_y: resp.target_grid_y }
          : prev
      );
    } catch (err: any) {
      setActionNotice(null);
      toast.error('Failed to move agent', err.message);
    }
  };

  const renderStatusPill = (status: string) => {
    const meta = getAgentStatusMeta(status);
    return (
      <Badge tone={meta.tone} dot pulse={meta.pulse}>
        {meta.label}
      </Badge>
    );
  };

  const filteredAgents = useMemo(() => {
    if (!hqState?.agents) return [];
    const q = agentSearch.trim().toLowerCase();
    if (!q) return hqState.agents;
    return hqState.agents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.callsign.toLowerCase().includes(q) ||
        a.role_title.toLowerCase().includes(q) ||
        (a.department_name && a.department_name.toLowerCase().includes(q))
    );
  }, [hqState, agentSearch]);

  return (
    <div className="flex flex-col h-[calc(100vh-112px)] min-h-[600px] bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-card animate-fadeIn">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between px-4 py-3 bg-white border-b border-slate-200/80 gap-3 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((s) => !s)}
            className="inline-flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 transition-colors"
            title="Toggle Activity & Room Sidebar"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/80 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Virtual Headquarters
              </h2>
              <Badge tone="indigo">2D Isometric Office</Badge>
              {realtimeStatus === 'CONNECTED' ? (
                <Badge tone="success" dot pulse>
                  <Wifi className="w-3 h-3 mr-0.5 inline" /> Live Synced
                </Badge>
              ) : realtimeStatus === 'RECONNECTING' ? (
                <Badge tone="warning" dot pulse>
                  Reconnecting...
                </Badge>
              ) : (
                <Badge tone="neutral">
                  <WifiOff className="w-3 h-3 mr-0.5 inline" /> Standby
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              Interactive simulation for {enterpriseName || hqState?.enterprise_name || 'Autonomous Enterprise'}
            </p>
          </div>
        </div>

        {/* Camera Controls */}
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="xs" onClick={handleZoomIn} title="Zoom In">
            <ZoomIn className="w-3.5 h-3.5" />
          </Button>
          <Button variant="outline" size="xs" onClick={handleZoomOut} title="Zoom Out">
            <ZoomOut className="w-3.5 h-3.5" />
          </Button>
          <Button variant="outline" size="xs" onClick={handleResetView} title="Fit View">
            <Maximize2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => fetchHQData(true)}
            disabled={refreshing}
            title="Refresh State"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Main Studio Body: Sidebar + Canvas + Slide-Over Profile */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden bg-[#F8FAFC]">
        {/* Left Studio Sidebar */}
        {sidebarOpen && (
          <aside className="absolute inset-y-0 left-0 lg:static w-72 shrink-0 bg-white border-r border-slate-200/80 flex flex-col min-h-0 z-20 shadow-lg lg:shadow-none">
            {/* Search Agents */}
            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={agentSearch}
                  onChange={(e) => setAgentSearch(e.target.value)}
                  placeholder="Search agent or role..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-5">
              {/* Department / Room Selector */}
              <div>
                <div className="px-1.5 mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>Departments & Rooms</span>
                  <span>{hqState?.rooms.length || 0}</span>
                </div>
                <div className="space-y-1">
                  {hqState?.rooms.map((room) => {
                    const occupantCount =
                      hqState.agents.filter((a) => a.room_id === room.id).length || 0;
                    const accent = getDepartmentAccent(room.department_code ?? undefined);
                    const isSelected = selectedRoom?.id === room.id;

                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => handleQuickJumpRoom(room.id)}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200'
                            : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${accent.bar}`} />
                          <span className="truncate">{room.name}</span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full">
                          {occupantCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Agents Directory */}
              <div>
                <div className="px-1.5 mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>AI Workforce</span>
                  <span>{filteredAgents.length}</span>
                </div>
                {filteredAgents.length === 0 ? (
                  <div className="px-2 py-3 text-[11px] text-slate-400 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    No matching agents in HQ.
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredAgents.map((ag) => {
                      const meta = getAgentStatusMeta(ag.status);
                      const isSelected = selectedAgent?.agent_id === ag.agent_id;
                      return (
                        <button
                          key={ag.agent_id}
                          type="button"
                          onClick={() => handleSelectAgentFromList(ag)}
                          className={`w-full text-left p-2 rounded-xl flex items-center gap-2.5 transition-all ${
                            isSelected
                              ? 'bg-indigo-50 border border-indigo-200'
                              : 'hover:bg-slate-50 border border-transparent'
                          }`}
                        >
                          <Avatar name={ag.name} status={ag.status} size="xs" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {ag.name}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {ag.current_task_title || ag.role_title}
                            </div>
                          </div>
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotColor}`}
                            title={meta.label}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Live HQ Activity Feed */}
              <div>
                <div className="px-1.5 mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <Activity className="w-3 h-3 text-emerald-500" />
                  <span>Live HQ Feed</span>
                </div>
                {liveFeed.length === 0 ? (
                  <div className="px-2.5 py-3 text-[11px] text-slate-400 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                    Real-time movements and status updates appear here.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {liveFeed.map((item) => (
                      <div
                        key={item.id}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] text-slate-700 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{item.text}</span>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {item.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Isometric Canvas Stage */}
        <div className="flex-1 relative overflow-hidden bg-[#F8FAFC]">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/85 z-20">
              <RefreshCw className="w-7 h-7 text-indigo-600 animate-spin mb-2.5" />
              <p className="text-xs font-semibold text-slate-700">
                Initializing 2D Isometric Headquarters...
              </p>
            </div>
          )}

          {error && !hqState && (
            <div className="absolute inset-0 flex items-center justify-center p-6 z-20 bg-white">
              <EmptyState
                icon={<Building2 className="w-6 h-6" />}
                title="Virtual Office Unavailable"
                description={error}
                primaryAction={{
                  label: 'Reload Workspace',
                  onClick: () => fetchHQData(true),
                }}
              />
            </div>
          )}

          {error && hqState && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 shadow-popover font-medium">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              {error}
            </div>
          )}

          {actionNotice && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow-popover flex items-center gap-2 animate-scaleUp">
              <Building2 className="w-3.5 h-3.5" />
              {actionNotice}
            </div>
          )}

          {hoveredAgent && !selectedAgent && (
            <div className="absolute bottom-4 left-4 z-20 px-3 py-2 rounded-xl bg-white/95 border border-slate-200 text-xs text-slate-800 flex items-center gap-2.5 shadow-popover backdrop-blur-sm pointer-events-none">
              <span className="font-bold text-slate-900">{hoveredAgent.callsign}</span>
              <span className="text-slate-500">({hoveredAgent.role_title})</span>
              {renderStatusPill(hoveredAgent.status)}
            </div>
          )}

          {/* Subtle Status Legend */}
          <div className="hidden sm:flex absolute bottom-4 right-4 z-20 items-center gap-3 px-3.5 py-2 rounded-xl bg-white/95 border border-slate-200/90 text-[11px] text-slate-600 backdrop-blur-sm shadow-card pointer-events-none font-medium">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Active
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400" /> Idle
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Waiting
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" /> Blocked
            </span>
          </div>

          <div
            ref={containerRef}
            className="w-full h-full cursor-grab active:cursor-grabbing"
          />

          {/* Right Slide-Over Agent Profile Panel */}
          {selectedAgent && (
            <div className="absolute top-0 right-0 w-80 h-full bg-white border-l border-slate-200 z-30 flex flex-col p-5 shadow-2xl overflow-y-auto text-slate-900 animate-slideInRight">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="text-[11px] uppercase tracking-wider font-bold text-indigo-600 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" /> AI Employee Profile
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedAgent(null)}
                  className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-5 flex flex-col items-center text-center">
                <Avatar name={selectedAgent.name} status={selectedAgent.status} size="xl" />
                <h3 className="text-base font-bold text-slate-900 mt-3">
                  {selectedAgent.name}
                </h3>
                <p className="text-xs font-mono font-semibold text-indigo-600 mt-0.5">
                  {selectedAgent.callsign}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{selectedAgent.role_title}</p>
                <div className="mt-2.5">{renderStatusPill(selectedAgent.status)}</div>
              </div>

              <div className="mt-5 space-y-2.5 text-xs bg-slate-50/90 p-3.5 rounded-xl border border-slate-200/80">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Department</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {selectedAgent.department_name || 'Executive'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Role Level</span>
                  <span className="font-mono font-semibold text-indigo-700">
                    {selectedAgent.role_level}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Location</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {selectedAgent.room_id === 'room_boardroom'
                      ? 'Executive Boardroom'
                      : selectedAgent.room_id === 'room_central_plaza'
                      ? 'Central Plaza'
                      : `${selectedAgent.department_name || 'Department'} Wing`}
                  </span>
                </div>
              </div>

              {/* Task Details Card */}
              <div className="mt-4">
                <h4 className="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-2 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5" /> Current Assignment
                </h4>
                {selectedAgent.current_task_title ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-2">
                    <div className="font-semibold text-slate-900 leading-snug">
                      {selectedAgent.current_task_title}
                    </div>
                    <div className="flex items-center justify-between text-slate-500">
                      <span>
                        Status:{' '}
                        <strong className="text-slate-800">
                          {selectedAgent.current_task_status || 'IN_PROGRESS'}
                        </strong>
                      </span>
                      {onOpenTaskModal && selectedAgent.current_task_id && (
                        <button
                          type="button"
                          onClick={() => onOpenTaskModal(selectedAgent.current_task_id!)}
                          className="text-indigo-600 hover:text-indigo-700 flex items-center gap-1 font-semibold"
                        >
                          Details <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                    No active task. Standby at desk.
                  </div>
                )}
              </div>

              <div className="mt-auto pt-5 space-y-2">
                <Button
                  variant="primary"
                  size="sm"
                  className="w-full"
                  leftIcon={<Building2 className="w-3.5 h-3.5" />}
                  onClick={() => handleSummonToBoardroom(selectedAgent)}
                >
                  Summon to Boardroom
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => handleReturnToDesk(selectedAgent)}
                >
                  Return to Workstation
                </Button>
                {onSendMessageToAgent && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    leftIcon={<MessageSquare className="w-3.5 h-3.5 text-indigo-600" />}
                    onClick={() => onSendMessageToAgent(selectedAgent.agent_id, selectedAgent.name)}
                  >
                    Direct Message
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Room Details Slide-Over Panel */}
          {selectedRoom && !selectedAgent && (
            <div className="absolute top-0 right-0 w-80 h-full bg-white border-l border-slate-200 z-30 flex flex-col p-5 shadow-2xl overflow-y-auto text-slate-900 animate-slideInRight">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="text-[11px] uppercase tracking-wider font-bold text-indigo-600 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" /> Room Details
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedRoom(null)}
                  className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4">
                <h3 className="text-base font-bold text-slate-900">{selectedRoom.name}</h3>
                <p className="text-xs text-slate-500 capitalize mt-0.5">
                  Type: {selectedRoom.room_type.replace('_', ' ')}
                </p>
              </div>

              <div className="mt-4 text-xs space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                <div className="flex justify-between">
                  <span className="text-slate-500">Dimensions</span>
                  <span className="font-mono text-slate-800">
                    {selectedRoom.width} × {selectedRoom.height} tiles
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Position</span>
                  <span className="font-mono text-slate-800">
                    ({selectedRoom.grid_x}, {selectedRoom.grid_y})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Door</span>
                  <span className="font-mono text-slate-800">
                    ({selectedRoom.door_grid_x}, {selectedRoom.door_grid_y})
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <h4 className="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-2">
                  Current Occupants
                </h4>
                {hqState?.agents.filter((a) => a.room_id === selectedRoom.id).length ? (
                  <div className="space-y-2">
                    {hqState?.agents
                      .filter((a) => a.room_id === selectedRoom.id)
                      .map((agent) => (
                        <div
                          key={agent.agent_id}
                          onClick={() => {
                            setSelectedAgent(agent);
                            setSelectedRoom(null);
                          }}
                          className="p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-200/80 hover:border-indigo-200 cursor-pointer flex items-center justify-between gap-2 text-xs transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {agent.name}
                            </div>
                            <div className="text-slate-500 text-[10px] truncate">
                              {agent.callsign} • {agent.role_title}
                            </div>
                          </div>
                          {renderStatusPill(agent.status)}
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                    Room is currently unoccupied.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
