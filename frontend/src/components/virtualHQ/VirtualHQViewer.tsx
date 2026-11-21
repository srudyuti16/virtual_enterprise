import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  Building2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCw,
  User,
  Clock,
  AlertCircle,
  PlayCircle,
  PauseCircle,
  XCircle,
  ArrowRight,
  MessageSquare,
  Compass,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { HQAgentLocation, HQRoom, VirtualHQStateResponse } from '../../types/virtualHq';
import { virtualHqApi } from '../../api/virtualHqApi';
import { createHQGame } from '../../virtualHQ/HQGame';
import { HQScene } from '../../virtualHQ/HQScene';
import { useEnterpriseRealtime } from '../../realtime/useEnterpriseRealtime';

interface VirtualHQViewerProps {
  enterpriseId: string;
  enterpriseName?: string;
  onOpenTaskModal?: (taskId: string) => void;
  onSendMessageToAgent?: (agentId: string, agentName: string) => void;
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

  const { status: realtimeStatus, on: onRealtimeEvent } = useEnterpriseRealtime(enterpriseId);

  // Real-time synchronization
  useEffect(() => {
    // 1. Live Agent Status Updates (IDLE, REASONING, ACTIVE, PAUSED)
    const unsubStatus = onRealtimeEvent('AGENT_STATUS_CHANGED', (event) => {
      const { agent_id, new_status } = event.payload;
      setHqState((prev) => {
        if (!prev) return prev;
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

    // 2. Live Agent Movement in Office
    const unsubMove = onRealtimeEvent('AGENT_MOVED', (event) => {
      const { agent_id, target_room_id, target_grid_x, target_grid_y } = event.payload;
      if (sceneRef.current) {
        sceneRef.current.animateAgentMovement(agent_id, target_grid_x, target_grid_y);
      }
      setHqState((prev) => {
        if (!prev) return prev;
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

    // 3. Live Task Assignment & Status Updates
    const unsubTask = onRealtimeEvent('TASK_STATUS_CHANGED', (event) => {
      const { task_id, title, new_status, assigned_agent_id } = event.payload;
      if (assigned_agent_id) {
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

  // Initialize Phaser Game once data is loaded and DOM container is mounted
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

  const handleZoomIn = () => {
    sceneRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    sceneRef.current?.zoomOut();
  };

  const handleResetView = () => {
    sceneRef.current?.resetView();
  };

  const handleQuickJumpRoom = (roomId: string) => {
    sceneRef.current?.focusRoom(roomId, true);
    const room = hqState?.rooms.find((r) => r.id === roomId);
    if (room) setSelectedRoom(room);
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
          setTimeout(() => setActionNotice(null), 3000);
        }
      );
      // Update local agent representation
      setSelectedAgent((prev) =>
        prev && prev.agent_id === agent.agent_id
          ? { ...prev, room_id: 'room_boardroom', grid_x: resp.target_grid_x, grid_y: resp.target_grid_y }
          : prev
      );
    } catch (err: any) {
      setActionNotice(`Failed to summon agent: ${err.message}`);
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
          setTimeout(() => setActionNotice(null), 3000);
        }
      );
      setSelectedAgent((prev) =>
        prev && prev.agent_id === agent.agent_id
          ? { ...prev, room_id: targetRoom, grid_x: resp.target_grid_x, grid_y: resp.target_grid_y }
          : prev
      );
    } catch (err: any) {
      setActionNotice(`Failed to return agent: ${err.message}`);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toUpperCase()) {
      case 'IDLE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Idle at Desk
          </span>
        );
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
            <PlayCircle className="w-3 h-3 text-cyan-400 animate-pulse" /> Executing Task
          </span>
        );
      case 'REASONING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-ping"></span> Boardroom Strategy
          </span>
        );
      case 'AWAITING_APPROVAL':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <Clock className="w-3 h-3 text-amber-400" /> Awaiting Founder Approval
          </span>
        );
      case 'PAUSED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-orange-500/10 text-orange-400 border border-orange-500/30">
            <PauseCircle className="w-3 h-3 text-orange-400" /> Paused
          </span>
        );
      case 'TERMINATED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/30">
            <XCircle className="w-3 h-3 text-rose-400" /> Decommissioned
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-slate-500/10 text-slate-400 border border-slate-500/30">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] bg-white text-slate-900 rounded-xl border border-slate-200 overflow-hidden relative shadow-sm">
      {/* Top Header & Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between px-4 py-2.5 bg-white border-b border-slate-200 z-10 gap-2">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg border border-blue-200">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 tracking-wide flex items-center gap-2">
              Virtual Headquarters
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                2D Isometric Office
              </span>
              {realtimeStatus === 'CONNECTED' ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Wifi className="w-3 h-3 text-emerald-600" />
                  Live Synced
                </span>
              ) : realtimeStatus === 'RECONNECTING' ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span>
                  Reconnecting...
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                  <WifiOff className="w-3 h-3 text-slate-500" />
                  Offline
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              Real-time workspace for {enterpriseName || hqState?.enterprise_name || 'Autonomous Enterprise'}
            </p>
          </div>
        </div>

        {/* Room Quick-Jump Pills */}
        <div className="hidden lg:flex items-center gap-1.5 overflow-x-auto py-1">
          <span className="text-xs text-slate-500 mr-1 flex items-center gap-1 font-semibold">
            <Compass className="w-3.5 h-3.5 text-slate-500" /> Jump:
          </span>
          {hqState?.rooms.map((room) => (
            <button
              key={room.id}
              onClick={() => handleQuickJumpRoom(room.id)}
              className="px-2.5 py-1 text-xs rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 transition-colors whitespace-nowrap font-medium"
            >
              {room.name}
            </button>
          ))}
        </div>

        {/* Camera Controls & Refresh */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleZoomIn}
            title="Zoom In"
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={handleZoomOut}
            title="Zoom Out"
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={handleResetView}
            title="Center View"
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => fetchHQData(true)}
            disabled={refreshing}
            title="Refresh Live State"
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Canvas Area */}
      <div className="flex-1 relative overflow-hidden bg-slate-50">
        {/* Loading Spinner */}
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 z-20">
            <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mb-3" />
            <p className="text-sm font-semibold text-slate-700">Rendering Virtual Headquarters isometric layout...</p>
          </div>
        )}

        {/* Error Notice */}
        {error && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 shadow-sm font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            {error}
          </div>
        )}

        {/* Action Notice Overlay */}
        {actionNotice && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold shadow-md border border-blue-500 flex items-center gap-2 animate-bounce">
            <Building2 className="w-4 h-4" />
            {actionNotice}
          </div>
        )}

        {/* Hover agent preview pill */}
        {hoveredAgent && !selectedAgent && (
          <div className="absolute bottom-4 left-4 z-20 px-3 py-1.5 rounded-lg bg-white/95 border border-slate-200 text-xs text-slate-800 flex items-center gap-2 shadow-md backdrop-blur-sm pointer-events-none">
            <span className="font-bold text-slate-900">{hoveredAgent.callsign}</span>
            <span className="text-slate-500">({hoveredAgent.role_title})</span>
            {getStatusBadge(hoveredAgent.status)}
          </div>
        )}

        {/* Status Legend Overlay (Bottom Left) */}
        <div className="absolute bottom-4 right-4 z-20 hidden md:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-white/90 border border-slate-200 text-xs text-slate-700 backdrop-blur-sm shadow-sm pointer-events-none font-medium">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Idle
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-500"></span> Active
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-purple-500"></span> Strategy/Reasoning
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500"></span> Approval
          </span>
        </div>

        {/* Phaser Container */}
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Agent Profile Side Panel (Right) */}
        {selectedAgent && (
          <div className="absolute top-0 right-0 w-80 h-full bg-white/95 border-l border-slate-200 z-30 flex flex-col p-5 shadow-2xl backdrop-blur-md overflow-y-auto text-slate-900 animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <span className="text-xs uppercase tracking-wider font-bold text-blue-600 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> AI Employee Profile
              </span>
              <button
                onClick={() => setSelectedAgent(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded hover:bg-slate-100 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 p-0.5 shadow-md">
                <div className="w-full h-full rounded-full bg-white flex items-center justify-center font-bold text-lg text-blue-600">
                  {selectedAgent.callsign.substring(0, 3)}
                </div>
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-2.5">{selectedAgent.name}</h3>
              <p className="text-xs font-mono font-semibold text-blue-600">{selectedAgent.callsign}</p>
              <p className="text-xs text-slate-500 mt-0.5">{selectedAgent.role_title}</p>
              <div className="mt-2">{getStatusBadge(selectedAgent.status)}</div>
            </div>

            {/* Department & Location */}
            <div className="mt-5 space-y-2.5 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Department:</span>
                <span className="font-semibold text-slate-800">
                  {selectedAgent.department_name || 'Executive'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Role Level:</span>
                <span className="font-mono font-semibold text-indigo-700">{selectedAgent.role_level}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current Room:</span>
                <span className="font-semibold text-slate-800">
                  {selectedAgent.room_id === 'room_boardroom'
                    ? 'Executive Boardroom'
                    : selectedAgent.room_id === 'room_central_plaza'
                    ? 'Central Plaza'
                    : `${selectedAgent.department_name || 'Department'} Wing`}
                </span>
              </div>
            </div>

            {/* Current Active Task Card */}
            <div className="mt-4">
              <h4 className="text-xs uppercase font-bold text-slate-500 mb-2">Active Task</h4>
              {selectedAgent.current_task_title ? (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="font-semibold text-slate-900">{selectedAgent.current_task_title}</div>
                  <div className="flex items-center justify-between text-slate-500">
                    <span>Status: <strong className="text-slate-700">{selectedAgent.current_task_status || 'IN_PROGRESS'}</strong></span>
                    {onOpenTaskModal && selectedAgent.current_task_id && (
                      <button
                        onClick={() => onOpenTaskModal(selectedAgent.current_task_id!)}
                        className="text-blue-600 hover:text-blue-700 flex items-center gap-1 font-semibold"
                      >
                        Details <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center italic">
                  No task currently assigned. Standby at desk.
                </div>
              )}
            </div>

            {/* Interactive Actions */}
            <div className="mt-auto pt-4 space-y-2">
              <button
                onClick={() => handleSummonToBoardroom(selectedAgent)}
                className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Building2 className="w-3.5 h-3.5" /> Summon to Boardroom
              </button>
              <button
                onClick={() => handleReturnToDesk(selectedAgent)}
                className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 border border-slate-200 transition-colors"
              >
                Return to Workstation
              </button>
              {onSendMessageToAgent && (
                <button
                  onClick={() => onSendMessageToAgent(selectedAgent.agent_id, selectedAgent.name)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-blue-700 text-xs font-semibold flex items-center justify-center gap-2 border border-slate-200 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-blue-600" /> Direct Message
                </button>
              )}
            </div>
          </div>
        )}

        {/* Room Info Side Panel (Right) */}
        {selectedRoom && !selectedAgent && (
          <div className="absolute top-0 right-0 w-80 h-full bg-white/95 border-l border-slate-200 z-30 flex flex-col p-5 shadow-2xl backdrop-blur-md overflow-y-auto text-slate-900 animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <span className="text-xs uppercase tracking-wider font-bold text-blue-600 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" /> Room Details
              </span>
              <button
                onClick={() => setSelectedRoom(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded hover:bg-slate-100 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="mt-4">
              <h3 className="text-lg font-bold text-slate-900">{selectedRoom.name}</h3>
              <p className="text-xs text-slate-500 capitalize">Type: {selectedRoom.room_type.replace('_', ' ')}</p>
            </div>

            <div className="mt-4 text-xs space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Dimensions:</span>
                <span className="font-mono text-slate-800">{selectedRoom.width} × {selectedRoom.height} tiles</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Position:</span>
                <span className="font-mono text-slate-800">({selectedRoom.grid_x}, {selectedRoom.grid_y})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Door:</span>
                <span className="font-mono text-slate-800">({selectedRoom.door_grid_x}, {selectedRoom.door_grid_y})</span>
              </div>
            </div>

            {/* Occupants in this room */}
            <div className="mt-5">
              <h4 className="text-xs uppercase font-bold text-slate-500 mb-2">Current Occupants</h4>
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
                        className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 cursor-pointer flex items-center justify-between text-xs transition-colors"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">{agent.name}</div>
                          <div className="text-slate-500 text-[10px]">{agent.callsign} • {agent.role_title}</div>
                        </div>
                        {getStatusBadge(agent.status)}
                      </div>
                    ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center italic">
                  Room is currently unoccupied.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
