import React, { useState, useEffect, useCallback, useMemo } from 'react';
import ReactFlow, {
  Node,
  Edge,
  Controls,
  Background,
  BackgroundVariant,
  MiniMap,
  useNodesState,
  useEdgesState,
  MarkerType,
} from 'reactflow';
import 'reactflow/dist/style.css';
import dagre from '@dagrejs/dagre';
import {
  Network,
  Plus,
  CheckCircle2,
  Sparkles,
  Edit3,
  Save,
  RotateCcw,
  Layers,
  AlertCircle,
} from 'lucide-react';

import {
  OrganizationHierarchyResponse,
  OrgRole,
  StructuredOrgHierarchy,
} from '../../types/organization';
import { organizationApi } from '../../api/organizationApi';
import { OrgRoleNode } from './OrgRoleNode';
import { RoleInspectorDrawer } from './RoleInspectorDrawer';
import { AddRoleModal } from './AddRoleModal';
import { GenerateOrgModal } from './GenerateOrgModal';

interface OrgHierarchyViewerProps {
  enterpriseId: string;
  enterpriseName: string;
  enterpriseStage?: string;
  hasBlueprint: boolean;
  onNavigateToBlueprint?: () => void;
}

const nodeWidth = 300;
const nodeHeight = 160;

const getLayoutedElements = (nodes: Node[], edges: Edge[], direction = 'TB') => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: direction, ranksep: 80, nodesep: 50 });

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
};

export const OrgHierarchyViewer: React.FC<OrgHierarchyViewerProps> = ({
  enterpriseId,
  enterpriseName,
  enterpriseStage,
  hasBlueprint,
  onNavigateToBlueprint,
}) => {
  const [organizations, setOrganizations] = useState<OrganizationHierarchyResponse[]>([]);
  const [currentOrg, setCurrentOrg] = useState<OrganizationHierarchyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Editing state
  const [isEditing, setIsEditing] = useState(false);
  const [editedOrgData, setEditedOrgData] = useState<StructuredOrgHierarchy | null>(null);

  // Inspector & Modal states
  const [selectedRole, setSelectedRole] = useState<OrgRole | null>(null);
  const [showAddRoleModal, setShowAddRoleModal] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // React Flow state
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const nodeTypes = useMemo(() => ({ orgRoleNode: OrgRoleNode }), []);

  // Fetch all organization versions for this enterprise
  const loadOrganizations = useCallback(
    async (selectOrgId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const orgs = await organizationApi.listOrganizations(enterpriseId);
        setOrganizations(orgs);

        let target: OrganizationHierarchyResponse | null = null;
        if (selectOrgId) {
          target = orgs.find((o) => o.id === selectOrgId) || null;
        }
        if (!target && orgs.length > 0) {
          // Default to latest version
          target = orgs[0];
        }

        setCurrentOrg(target);
        if (target) {
          setEditedOrgData(JSON.parse(JSON.stringify(target.org_data)));
        }
      } catch (err: any) {
        setError(err.response?.data?.detail || err.message || 'Failed to load organization hierarchy.');
      } finally {
        setLoading(false);
      }
    },
    [enterpriseId]
  );

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  // Synchronize React Flow nodes & edges when currentOrg or editedOrgData changes
  const buildGraphElements = useCallback((orgData: StructuredOrgHierarchy) => {
    const rawNodes: Node[] = orgData.roles.map((role) => {
      const dept = orgData.departments.find((d) => d.code === role.department_code);
      return {
        id: role.role_id,
        type: 'orgRoleNode',
        data: {
          ...role,
          department_name: dept?.name,
        },
        position: { x: 0, y: 0 },
      };
    });

    const rawEdges: Edge[] = [];
    orgData.roles.forEach((role) => {
      if (role.reports_to) {
        rawEdges.push({
          id: `e-${role.reports_to}-${role.role_id}`,
          source: role.reports_to,
          target: role.role_id,
          type: 'smoothstep',
          animated: true,
          style: { stroke: '#60A5FA', strokeWidth: 2 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: '#60A5FA',
            width: 14,
            height: 14,
          },
        });
      }
    });

    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      rawNodes,
      rawEdges,
      'TB'
    );
    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
  }, [setNodes, setEdges]);

  useEffect(() => {
    const dataToRender = isEditing ? editedOrgData : currentOrg?.org_data;
    if (dataToRender) {
      buildGraphElements(dataToRender);
    }
  }, [currentOrg, editedOrgData, isEditing, buildGraphElements]);

  // Node selection handler
  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const roleId = node.id;
      const activeData = isEditing ? editedOrgData : currentOrg?.org_data;
      const found = activeData?.roles.find((r) => r.role_id === roleId);
      if (found) {
        setSelectedRole(found);
      }
    },
    [isEditing, editedOrgData, currentOrg]
  );

  // Generate new hierarchy
  const handleGenerate = async (req: any) => {
    setIsGenerating(true);
    setError(null);
    try {
      const generated = await organizationApi.generateOrganization(enterpriseId, req);
      await loadOrganizations(generated.id);
      setActionSuccess(`Generated version ${generated.version} successfully!`);
      setShowGenerateModal(false);
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      throw err;
    } finally {
      setIsGenerating(false);
    }
  };

  // Manual editing: update single role
  const handleUpdateRole = (updatedRole: OrgRole) => {
    if (!editedOrgData) return;
    const nextRoles = editedOrgData.roles.map((r) =>
      r.role_id === updatedRole.role_id ? updatedRole : r
    );
    const updatedData: StructuredOrgHierarchy = {
      ...editedOrgData,
      roles: nextRoles,
    };
    setEditedOrgData(updatedData);
    setSelectedRole(updatedRole);
  };

  // Manual editing: add role
  const handleAddRole = (newRole: OrgRole) => {
    if (!editedOrgData) return;
    const updatedData: StructuredOrgHierarchy = {
      ...editedOrgData,
      roles: [...editedOrgData.roles, newRole],
    };
    setEditedOrgData(updatedData);
    setSelectedRole(newRole);
    setActionSuccess(`Added role ${newRole.role_id} to hierarchy draft.`);
    setTimeout(() => setActionSuccess(null), 3000);
  };

  // Manual editing: delete role
  const handleDeleteRole = (roleId: string) => {
    if (!editedOrgData) return;
    // Check if other roles report to this role
    const subordinates = editedOrgData.roles.filter((r) => r.reports_to === roleId);
    if (subordinates.length > 0) {
      alert(
        `Cannot delete role "${roleId}": ${subordinates.length} role(s) (${subordinates
          .map((s) => s.role_id)
          .join(', ')}) report to it. Please reassign their reporting target first.`
      );
      return;
    }

    const nextRoles = editedOrgData.roles.filter((r) => r.role_id !== roleId);
    const updatedData: StructuredOrgHierarchy = {
      ...editedOrgData,
      roles: nextRoles,
    };
    setEditedOrgData(updatedData);
    setSelectedRole(null);
    setActionSuccess(`Removed role ${roleId} from draft.`);
    setTimeout(() => setActionSuccess(null), 3000);
  };

  // Save manual modifications to backend
  const handleSaveModifications = async () => {
    if (!currentOrg || !editedOrgData) return;
    setIsSaving(true);
    setError(null);
    try {
      const updated = await organizationApi.updateOrganization(
        enterpriseId,
        currentOrg.id,
        editedOrgData
      );
      setCurrentOrg(updated);
      setIsEditing(false);
      setActionSuccess('Modifications saved and validated successfully!');
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setError(
        err.response?.data?.detail || err.message || 'Failed to save modifications.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Discard manual modifications
  const handleDiscardModifications = () => {
    if (currentOrg) {
      setEditedOrgData(JSON.parse(JSON.stringify(currentOrg.org_data)));
    }
    setIsEditing(false);
    setError(null);
  };

  // Approve organization
  const handleApprove = async () => {
    if (!currentOrg) return;
    const confirmApprove = window.confirm(
      'Approve this organizational hierarchy? This will officially lock this structure and synchronize dynamic departments and roles to the enterprise core.'
    );
    if (!confirmApprove) return;

    setError(null);
    try {
      const approved = await organizationApi.approveOrganization(
        enterpriseId,
        currentOrg.id,
        true
      );
      setCurrentOrg(approved);
      setActionSuccess('Organization approved and departments synchronized!');
      setTimeout(() => setActionSuccess(null), 4000);
      loadOrganizations(approved.id);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Approval failed.');
    }
  };

  const activeOrgData = isEditing ? editedOrgData : currentOrg?.org_data;

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-200">
              <Network className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  {enterpriseName} Organizational Architecture
                </h2>
                {currentOrg && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      currentOrg.status === 'APPROVED'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : currentOrg.status === 'MODIFIED'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : currentOrg.status === 'SUPERSEDED'
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}
                  >
                    {currentOrg.status}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Stage-aware reporting hierarchy, operational mandates, and dynamic roles
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Version Selector */}
          {organizations.length > 0 && (
            <select
              value={currentOrg?.id || ''}
              onChange={(e) => {
                const selected = organizations.find((o) => o.id === e.target.value);
                if (selected) {
                  setCurrentOrg(selected);
                  setEditedOrgData(JSON.parse(JSON.stringify(selected.org_data)));
                  setIsEditing(false);
                }
              }}
              className="bg-slate-50 border border-slate-300 text-slate-800 text-xs rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600 font-semibold"
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  v{org.version} ({org.status}) - {new Date(org.created_at).toLocaleDateString()}
                </option>
              ))}
            </select>
          )}

          {/* Edit Mode Buttons */}
          {currentOrg && currentOrg.status !== 'SUPERSEDED' && (
            <>
              {isEditing ? (
                <>
                  <button
                    onClick={() => setShowAddRoleModal(true)}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 flex items-center gap-1.5 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Position
                  </button>
                  <button
                    onClick={handleSaveModifications}
                    disabled={isSaving}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isSaving ? 'Validating...' : 'Save Changes'}
                  </button>
                  <button
                    onClick={handleDiscardModifications}
                    className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-300 text-xs font-semibold rounded-xl transition flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Discard
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 flex items-center gap-1.5 transition"
                >
                  <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                  Manual Edit Mode
                </button>
              )}
            </>
          )}

          {/* Approve Button */}
          {currentOrg && currentOrg.status !== 'APPROVED' && (
            <button
              onClick={handleApprove}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Approve Structure
            </button>
          )}

          {/* Generate Button */}
          <button
            onClick={() => setShowGenerateModal(true)}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Synthesize Organization
          </button>
        </div>
      </div>

      {/* Alert Notices */}
      {actionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-start gap-2.5 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold text-rose-900">Hierarchy Validation Notice:</span>
            <p className="text-rose-700 font-mono text-[11px] whitespace-pre-wrap">{error}</p>
          </div>
        </div>
      )}

      {/* Consolidation Summary Banner */}
      {activeOrgData && activeOrgData.consolidation_summary && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-xs shadow-sm">
          <div className="p-1.5 rounded-lg bg-amber-100 text-amber-800 border border-amber-300 shrink-0 mt-0.5">
            <Layers className="w-4 h-4" />
          </div>
          <div className="space-y-1 flex-1">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-amber-900">
                Stage-Aware Operational Consolidation
              </h4>
              <span className="text-[10px] text-amber-800 font-mono font-semibold">
                {activeOrgData.roles.length} Roles • {activeOrgData.departments.length} Departments
              </span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              {activeOrgData.consolidation_summary}
            </p>
            {activeOrgData.stage_adaptations && (
              <p className="text-[11px] text-slate-500 italic mt-1 font-medium">
                Scaling Adaptation: {activeOrgData.stage_adaptations}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Main Interactive React Flow Canvas */}
      {loading ? (
        <div className="h-[600px] bg-slate-50 border border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-3 text-slate-500">
          <div className="w-8 h-8 border-2 border-blue-600/20 border-t-blue-600 rounded-full animate-spin" />
          <span className="text-xs font-semibold">Loading organizational graph...</span>
        </div>
      ) : organizations.length === 0 ? (
        /* Empty State */
        <div className="h-[450px] bg-white border border-slate-200 rounded-2xl p-8 flex flex-col items-center justify-center text-center max-w-2xl mx-auto shadow-sm">
          <div className="p-4 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 mb-4">
            <Network className="w-10 h-10" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-2">
            No Organizational Hierarchy Generated Yet
          </h3>
          <p className="text-sm text-slate-500 mb-6 max-w-md">
            The Dynamic Organization Generator translates your approved AI business blueprint into a
            deterministic reporting tree with concrete responsibilities and tools.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!hasBlueprint && onNavigateToBlueprint && (
              <button
                onClick={onNavigateToBlueprint}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition"
              >
                Go to Strategic Blueprint First
              </button>
            )}
            <button
              onClick={() => setShowGenerateModal(true)}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center gap-2 transition"
            >
              <Sparkles className="w-4 h-4" />
              Synthesize Initial Organization
            </button>
          </div>
        </div>
      ) : (
        /* React Flow Canvas Container */
        <div className="relative h-[650px] bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          {/* Status Indicator Pill */}
          <div className="absolute top-4 left-4 z-10 flex items-center gap-2 pointer-events-none">
            <div className="bg-white/95 backdrop-blur-md border border-slate-200 px-3 py-1.5 rounded-xl shadow-sm flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-bold text-slate-800">
                {isEditing ? 'Editing Draft Mode' : `Version ${currentOrg?.version || 1}`}
              </span>
            </div>
            {isEditing && (
              <span className="bg-amber-50 border border-amber-200 text-amber-800 text-[11px] px-2.5 py-1 rounded-xl font-semibold shadow-sm">
                Unsaved Changes
              </span>
            )}
          </div>

          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.3 }}
            minZoom={0.2}
            maxZoom={1.5}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1.5}
              color="#cbd5e1"
            />
            <Controls className="!bg-white !border-slate-200 !fill-slate-600 !rounded-xl !overflow-hidden shadow-md" />
            <MiniMap
              nodeColor={() => '#2563eb'}
              maskColor="rgba(241, 245, 249, 0.7)"
              className="!bg-white/95 !border-slate-200 !rounded-xl !overflow-hidden !bottom-4 !right-4 shadow-md"
            />
          </ReactFlow>
        </div>
      )}

      {/* Role Inspector Drawer */}
      <RoleInspectorDrawer
        role={selectedRole}
        allRoles={activeOrgData?.roles || []}
        departments={activeOrgData?.departments || []}
        isEditingOrg={isEditing}
        onClose={() => setSelectedRole(null)}
        onUpdateRole={handleUpdateRole}
        onDeleteRole={handleDeleteRole}
      />

      {/* Add Role Modal */}
      {showAddRoleModal && (
        <AddRoleModal
          departments={activeOrgData?.departments || []}
          existingRoles={activeOrgData?.roles || []}
          onAddRole={handleAddRole}
          onClose={() => setShowAddRoleModal(false)}
        />
      )}

      {/* Generate Org Modal */}
      {showGenerateModal && (
        <GenerateOrgModal
          currentStage={enterpriseStage}
          onGenerate={handleGenerate}
          onClose={() => setShowGenerateModal(false)}
          isLoading={isGenerating}
        />
      )}
    </div>
  );
};
