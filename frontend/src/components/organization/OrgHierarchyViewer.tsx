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
  ChevronsUpDown,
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
import { Badge, Button, Card, ConfirmDialog, EmptyState, Skeleton } from '../ui';
import { toast } from '../../stores/useToastStore';

interface OrgHierarchyViewerProps {
  enterpriseId: string;
  enterpriseName: string;
  enterpriseStage?: string;
  hasBlueprint: boolean;
  onNavigateToBlueprint?: () => void;
}

const nodeWidth = 288;
const nodeHeight = 165;

const getLayoutedElements = (nodes: Node[], edges: Edge[], direction = 'TB') => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: direction, ranksep: 85, nodesep: 48 });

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

  const [isEditing, setIsEditing] = useState(false);
  const [editedOrgData, setEditedOrgData] = useState<StructuredOrgHierarchy | null>(null);

  const [selectedRole, setSelectedRole] = useState<OrgRole | null>(null);
  const [showAddRoleModal, setShowAddRoleModal] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isApproveConfirmOpen, setIsApproveConfirmOpen] = useState(false);

  // Interactive tree collapse & department filter
  const [collapsedRoleIds, setCollapsedRoleIds] = useState<Set<string>>(new Set());
  const [deptFilter, setDeptFilter] = useState<string>('ALL');

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const nodeTypes = useMemo(() => ({ orgRoleNode: OrgRoleNode }), []);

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

  const handleToggleCollapse = useCallback((roleId: string) => {
    setCollapsedRoleIds((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  }, []);

  const buildGraphElements = useCallback(
    (orgData: StructuredOrgHierarchy) => {
      // Determine hidden descendant nodes from collapsed ancestors
      const hiddenIds = new Set<string>();
      const childrenMap = new Map<string, string[]>();
      orgData.roles.forEach((r) => {
        if (r.reports_to) {
          const list = childrenMap.get(r.reports_to) || [];
          list.push(r.role_id);
          childrenMap.set(r.reports_to, list);
        }
      });

      const hideDescendants = (parentId: string) => {
        const kids = childrenMap.get(parentId) || [];
        kids.forEach((kid) => {
          hiddenIds.add(kid);
          hideDescendants(kid);
        });
      };

      collapsedRoleIds.forEach((cid) => hideDescendants(cid));

      const visibleRoles = orgData.roles.filter((r) => {
        if (hiddenIds.has(r.role_id)) return false;
        if (deptFilter !== 'ALL' && r.department_code !== deptFilter && r.reports_to !== null) {
          return false;
        }
        return true;
      });

      const visibleIdSet = new Set(visibleRoles.map((r) => r.role_id));

      const rawNodes: Node[] = visibleRoles.map((role) => {
        const dept = orgData.departments.find((d) => d.code === role.department_code);
        const childCount = (childrenMap.get(role.role_id) || []).length;
        return {
          id: role.role_id,
          type: 'orgRoleNode',
          data: {
            ...role,
            department_name: dept?.name,
            childCount,
            isCollapsed: collapsedRoleIds.has(role.role_id),
            onToggleCollapse: handleToggleCollapse,
          },
          position: { x: 0, y: 0 },
        };
      });

      const rawEdges: Edge[] = [];
      visibleRoles.forEach((role) => {
        if (role.reports_to && visibleIdSet.has(role.reports_to)) {
          rawEdges.push({
            id: `e-${role.reports_to}-${role.role_id}`,
            source: role.reports_to,
            target: role.role_id,
            type: 'smoothstep',
            animated: false,
            style: { stroke: '#94a3b8', strokeWidth: 1.75 },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: '#64748b',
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
    },
    [setNodes, setEdges, collapsedRoleIds, deptFilter, handleToggleCollapse]
  );

  useEffect(() => {
    const dataToRender = isEditing ? editedOrgData : currentOrg?.org_data;
    if (dataToRender) {
      buildGraphElements(dataToRender);
    }
  }, [currentOrg, editedOrgData, isEditing, buildGraphElements]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const roleId = node.id;
      const activeData = isEditing ? editedOrgData : currentOrg?.org_data;
      const found = activeData?.roles.find((r) => r.role_id === roleId);
      if (found) setSelectedRole(found);
    },
    [isEditing, editedOrgData, currentOrg]
  );

  const handleGenerate = async (req: any) => {
    setIsGenerating(true);
    setError(null);
    try {
      const generated = await organizationApi.generateOrganization(enterpriseId, req);
      await loadOrganizations(generated.id);
      toast.success(`Organization v${generated.version} synthesized`);
      setShowGenerateModal(false);
    } catch (err: any) {
      throw err;
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUpdateRole = (updatedRole: OrgRole) => {
    if (!editedOrgData) return;
    const nextRoles = editedOrgData.roles.map((r) =>
      r.role_id === updatedRole.role_id ? updatedRole : r
    );
    setEditedOrgData({ ...editedOrgData, roles: nextRoles });
    setSelectedRole(updatedRole);
    toast.info(`Updated draft role ${updatedRole.role_id}`);
  };

  const handleAddRole = (newRole: OrgRole) => {
    if (!editedOrgData) return;
    setEditedOrgData({
      ...editedOrgData,
      roles: [...editedOrgData.roles, newRole],
    });
    setSelectedRole(newRole);
    toast.success(`Added ${newRole.title} to draft`);
  };

  const handleDeleteRole = (roleId: string) => {
    if (!editedOrgData) return;
    const subordinates = editedOrgData.roles.filter((r) => r.reports_to === roleId);
    if (subordinates.length > 0) {
      toast.error(
        `Cannot delete ${roleId}`,
        `${subordinates.length} role(s) report directly to it. Reassign subordinates first.`
      );
      return;
    }

    const nextRoles = editedOrgData.roles.filter((r) => r.role_id !== roleId);
    setEditedOrgData({ ...editedOrgData, roles: nextRoles });
    setSelectedRole(null);
    toast.info(`Removed role ${roleId} from draft`);
  };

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
      toast.success('Organization hierarchy saved');
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Failed to save modifications.';
      setError(msg);
      toast.error('Validation failed', msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscardModifications = () => {
    if (currentOrg) {
      setEditedOrgData(JSON.parse(JSON.stringify(currentOrg.org_data)));
    }
    setIsEditing(false);
    setError(null);
    toast.info('Draft edits discarded');
  };

  const handleApprove = async () => {
    if (!currentOrg) return;
    setIsApproveConfirmOpen(false);
    setError(null);
    try {
      const approved = await organizationApi.approveOrganization(
        enterpriseId,
        currentOrg.id,
        true
      );
      setCurrentOrg(approved);
      toast.success('Organization structure approved', 'Departments synchronized to enterprise core.');
      loadOrganizations(approved.id);
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Approval failed.';
      setError(msg);
      toast.error('Approval failed', msg);
    }
  };

  const activeOrgData = isEditing ? editedOrgData : currentOrg?.org_data;

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Unified Action & Filter Bar */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/80 flex items-center justify-center shrink-0">
              <Network className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {enterpriseName} Reporting Tree
                </h2>
                {currentOrg && (
                  <Badge
                    tone={
                      currentOrg.status === 'APPROVED'
                        ? 'success'
                        : currentOrg.status === 'MODIFIED'
                        ? 'warning'
                        : 'indigo'
                    }
                    dot
                  >
                    {currentOrg.status}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Interactive reporting chain — click any position node to inspect tools, mandate, and KPIs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {organizations.length > 0 && (
              <select
                value={currentOrg?.id || ''}
                onChange={(e) => {
                  const selected = organizations.find((o) => o.id === e.target.value);
                  if (selected) {
                    setCurrentOrg(selected);
                    setEditedOrgData(JSON.parse(JSON.stringify(selected.org_data)));
                    setIsEditing(false);
                    setCollapsedRoleIds(new Set());
                  }
                }}
                className="h-8 bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 font-medium"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    v{org.version} ({org.status})
                  </option>
                ))}
              </select>
            )}

            {activeOrgData && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ChevronsUpDown className="w-3.5 h-3.5" />}
                onClick={() => {
                  if (collapsedRoleIds.size > 0) {
                    setCollapsedRoleIds(new Set());
                  } else {
                    const mgrs = activeOrgData.roles
                      .filter((r) => r.reports_to !== null && activeOrgData.roles.some((c) => c.reports_to === r.role_id))
                      .map((r) => r.role_id);
                    setCollapsedRoleIds(new Set(mgrs));
                  }
                }}
              >
                {collapsedRoleIds.size > 0 ? 'Expand All' : 'Collapse Teams'}
              </Button>
            )}

            {currentOrg && currentOrg.status !== 'SUPERSEDED' && (
              <>
                {isEditing ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => setShowAddRoleModal(true)}
                    >
                      Add Position
                    </Button>
                    <Button
                      variant="success"
                      size="sm"
                      loading={isSaving}
                      leftIcon={<Save className="w-3.5 h-3.5" />}
                      onClick={handleSaveModifications}
                    >
                      Save
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                      onClick={handleDiscardModifications}
                    >
                      Discard
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Edit3 className="w-3.5 h-3.5 text-indigo-600" />}
                    onClick={() => setIsEditing(true)}
                  >
                    Edit Mode
                  </Button>
                )}
              </>
            )}

            {currentOrg && currentOrg.status !== 'APPROVED' && (
              <Button
                variant="success"
                size="sm"
                leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                onClick={() => setIsApproveConfirmOpen(true)}
              >
                Approve Structure
              </Button>
            )}

            <Button
              variant="primary"
              size="sm"
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={() => setShowGenerateModal(true)}
            >
              Synthesize Org
            </Button>
          </div>
        </div>

        {/* Department Filter Pills */}
        {activeOrgData && activeOrgData.departments.length > 0 && (
          <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 mr-1">Filter department:</span>
            <button
              type="button"
              onClick={() => setDeptFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                deptFilter === 'ALL'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All ({activeOrgData.roles.length})
            </button>
            {activeOrgData.departments.map((d) => (
              <button
                key={d.code}
                type="button"
                onClick={() => setDeptFilter(d.code)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  deptFilter === d.code
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {d.name} ({d.code})
              </button>
            ))}
          </div>
        )}
      </Card>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-start gap-2.5 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold text-rose-900">Hierarchy Validation Notice</span>
            <p className="text-rose-700 font-mono text-[11px] whitespace-pre-wrap">{error}</p>
          </div>
        </div>
      )}

      {activeOrgData && activeOrgData.consolidation_summary && (
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 flex items-start gap-3 text-xs">
          <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700 border border-amber-200 shrink-0 mt-0.5">
            <Layers className="w-4 h-4" />
          </div>
          <div className="space-y-1 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-amber-950">Stage-Aware Operational Summary</h4>
              <Badge tone="warning">
                {activeOrgData.roles.length} Roles • {activeOrgData.departments.length} Departments
              </Badge>
            </div>
            <p className="text-slate-700 leading-relaxed">{activeOrgData.consolidation_summary}</p>
          </div>
        </div>
      )}

      {/* Main Interactive React Flow Canvas */}
      {loading ? (
        <Card className="h-[580px] flex flex-col items-center justify-center gap-4">
          <Skeleton className="h-12 w-64" />
          <div className="flex gap-8">
            <Skeleton className="h-28 w-56" />
            <Skeleton className="h-28 w-56" />
          </div>
        </Card>
      ) : organizations.length === 0 ? (
        <EmptyState
          icon={<Network className="w-6 h-6" />}
          title="No organizational hierarchy generated yet"
          description="Translate your strategic AI blueprint into a clear reporting tree with managers, specialists, tools, and mandates."
          secondaryAction={
            !hasBlueprint && onNavigateToBlueprint
              ? { label: 'Open Strategic Blueprint', onClick: onNavigateToBlueprint }
              : undefined
          }
          primaryAction={{
            label: 'Synthesize Initial Organization',
            icon: <Sparkles className="w-4 h-4" />,
            onClick: () => setShowGenerateModal(true),
          }}
        />
      ) : (
        <div className="relative h-[640px] bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-card">
          <div className="absolute top-4 left-4 z-10 flex items-center gap-2 pointer-events-none">
            <div className="bg-white/95 backdrop-blur-md border border-slate-200 px-3 py-1.5 rounded-xl shadow-xs flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-semibold text-slate-800">
                {isEditing ? 'Editing Draft' : `Version ${currentOrg?.version || 1}`}
              </span>
            </div>
            {isEditing && <Badge tone="warning">Unsaved Draft</Badge>}
          </div>

          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.25 }}
            minZoom={0.2}
            maxZoom={1.6}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1.2}
              color="#cbd5e1"
            />
            <Controls className="!bg-white !border-slate-200 !rounded-xl !overflow-hidden !shadow-card" />
            <MiniMap
              nodeColor={() => '#4f46e5'}
              maskColor="rgba(248, 250, 252, 0.75)"
              className="!bg-white/95 !border-slate-200 !rounded-xl !overflow-hidden !bottom-4 !right-4 !shadow-card"
            />
          </ReactFlow>
        </div>
      )}

      <RoleInspectorDrawer
        role={selectedRole}
        allRoles={activeOrgData?.roles || []}
        departments={activeOrgData?.departments || []}
        isEditingOrg={isEditing}
        onClose={() => setSelectedRole(null)}
        onUpdateRole={handleUpdateRole}
        onDeleteRole={handleDeleteRole}
      />

      {showAddRoleModal && (
        <AddRoleModal
          departments={activeOrgData?.departments || []}
          existingRoles={activeOrgData?.roles || []}
          onAddRole={handleAddRole}
          onClose={() => setShowAddRoleModal(false)}
        />
      )}

      {showGenerateModal && (
        <GenerateOrgModal
          currentStage={enterpriseStage}
          onGenerate={handleGenerate}
          onClose={() => setShowGenerateModal(false)}
          isLoading={isGenerating}
        />
      )}

      <ConfirmDialog
        isOpen={isApproveConfirmOpen}
        onClose={() => setIsApproveConfirmOpen(false)}
        onConfirm={handleApprove}
        variant="primary"
        title="Approve Organizational Structure?"
        description="Lock this version and synchronize all dynamic departments and reporting roles into your enterprise core."
        confirmLabel="Approve & Synchronize"
      />
    </div>
  );
};
