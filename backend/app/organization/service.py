from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid
from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.infrastructure.llm.base import LLMError
from app.infrastructure.llm.factory import get_llm_provider
from app.models import (
    BusinessAnalysis,
    Department,
    DepartmentRole,
    Enterprise,
    OrganizationHierarchy,
    OrgStatusEnum,
    User,
)
from app.organization.prompts import (
    ORG_GENERATOR_SYSTEM_PROMPT,
    build_org_generation_prompt,
)
from app.organization.schemas import (
    OrgGenerateRequest,
    ReactFlowEdge,
    ReactFlowOrgGraph,
    ReactFlowNode,
    ReactFlowPosition,
    StructuredOrgHierarchy,
)
from app.organization.validator import HierarchyValidationError, validate_org_hierarchy


class OrganizationService:
    """Service orchestrating dynamic organizational hierarchy generation,
    reporting tree consistency validation, versioning, manual editing, and approval.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def _verify_enterprise_ownership(self, enterprise_id: uuid.UUID, user_id: uuid.UUID) -> Enterprise:
        stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
        result = await self.db.execute(stmt)
        enterprise = result.scalar_one_or_none()

        if not enterprise:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Enterprise not found.",
            )

        if enterprise.owner_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You do not have permission to manage this enterprise.",
            )

        return enterprise

    async def generate_organization(
        self,
        enterprise_id: uuid.UUID,
        user: User,
        payload: OrgGenerateRequest,
    ) -> OrganizationHierarchy:
        """Generate a structured organizational hierarchy from an approved business blueprint."""
        enterprise = await self._verify_enterprise_ownership(enterprise_id, user.id)

        # 1. Fetch referenced or latest blueprint
        if payload.blueprint_id:
            stmt = select(BusinessAnalysis).where(
                BusinessAnalysis.id == payload.blueprint_id,
                BusinessAnalysis.enterprise_id == enterprise.id,
            )
            blueprint_rec = (await self.db.execute(stmt)).scalar_one_or_none()
            if not blueprint_rec:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Specified business blueprint was not found.",
                )
        else:
            # Prefer APPROVED, otherwise latest GENERATED
            stmt = (
                select(BusinessAnalysis)
                .where(BusinessAnalysis.enterprise_id == enterprise.id)
                .order_by(BusinessAnalysis.status == "APPROVED", BusinessAnalysis.version.desc())
            )
            blueprint_rec = (await self.db.execute(stmt)).scalars().first()

        if not blueprint_rec:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="An approved or generated business blueprint is required to generate the organization hierarchy. Please generate an AI blueprint first.",
            )

        target_stage = payload.target_stage or enterprise.stage or "MVP"
        blueprint_data = blueprint_rec.blueprint_data

        # 2. Build prompt
        prompt = build_org_generation_prompt(
            enterprise_name=enterprise.name,
            stage=target_stage,
            industry=enterprise.industry,
            blueprint_data=blueprint_data,
        )

        llm = get_llm_provider()
        target_model = payload.model or settings.OLLAMA_MODEL
        temp = payload.temperature if payload.temperature is not None else 0.2

        try:
            raw_json = await llm.generate_json(
                prompt=prompt,
                system_prompt=ORG_GENERATOR_SYSTEM_PROMPT,
                model=target_model,
                temperature=temp,
            )
        except LLMError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"LLM Organization Generator error: {exc}",
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Unexpected error communicating with LLM: {exc}",
            )

        # 3. Pydantic schema validation
        try:
            structured_org = StructuredOrgHierarchy.model_validate(raw_json)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"LLM organization output failed schema validation: {exc}",
            )

        # 4. Strict Hierarchy Consistency & Acyclicity Validation
        try:
            validate_org_hierarchy(structured_org)
        except HierarchyValidationError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Organizational hierarchy validation failed: {exc}",
            )

        # 5. Versioning
        version_stmt = select(func.coalesce(func.max(OrganizationHierarchy.version), 0)).where(
            OrganizationHierarchy.enterprise_id == enterprise.id
        )
        max_ver = (await self.db.execute(version_stmt)).scalar_one()
        next_ver = max_ver + 1

        org_record = OrganizationHierarchy(
            enterprise_id=enterprise.id,
            blueprint_id=blueprint_rec.id,
            version=next_ver,
            status=OrgStatusEnum.GENERATED,
            org_data=structured_org.model_dump(),
            founder_modifications={},
            llm_provider=settings.LLM_PROVIDER,
            model_name=target_model,
        )

        self.db.add(org_record)
        await self.db.commit()
        await self.db.refresh(org_record)

        return org_record

    async def list_organizations(
        self,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> List[OrganizationHierarchy]:
        await self._verify_enterprise_ownership(enterprise_id, user_id)
        stmt = (
            select(OrganizationHierarchy)
            .where(OrganizationHierarchy.enterprise_id == enterprise_id)
            .order_by(OrganizationHierarchy.version.desc())
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_organization(
        self,
        enterprise_id: uuid.UUID,
        org_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> OrganizationHierarchy:
        await self._verify_enterprise_ownership(enterprise_id, user_id)
        stmt = select(OrganizationHierarchy).where(
            OrganizationHierarchy.id == org_id,
            OrganizationHierarchy.enterprise_id == enterprise_id,
        )
        result = await self.db.execute(stmt)
        org = result.scalar_one_or_none()
        if not org:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Organization hierarchy version not found.",
            )
        return org

    async def update_organization(
        self,
        enterprise_id: uuid.UUID,
        org_id: uuid.UUID,
        user_id: uuid.UUID,
        modified_hierarchy: StructuredOrgHierarchy,
    ) -> OrganizationHierarchy:
        """Allow manual founder modifications to roles, reporting relations, or departments,
        re-validating hierarchy invariants before persistence.
        """
        org_rec = await self.get_organization(enterprise_id, org_id, user_id)

        # Enforce validation on modified data
        try:
            validate_org_hierarchy(modified_hierarchy)
        except HierarchyValidationError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Modified organization hierarchy failed validation: {exc}",
            )

        modifications = {
            "edited_at": datetime.now(timezone.utc).isoformat(),
            "previous_role_count": len(org_rec.org_data.get("roles", [])),
            "new_role_count": len(modified_hierarchy.roles),
        }

        org_rec.org_data = modified_hierarchy.model_dump()
        org_rec.founder_modifications = modifications
        org_rec.status = OrgStatusEnum.MODIFIED
        org_rec.updated_at = datetime.now(timezone.utc)

        self.db.add(org_rec)
        await self.db.commit()
        await self.db.refresh(org_rec)

        return org_rec

    async def approve_organization(
        self,
        enterprise_id: uuid.UUID,
        org_id: uuid.UUID,
        user_id: uuid.UUID,
        sync_to_departments: bool = True,
    ) -> OrganizationHierarchy:
        """Officially approve an organization hierarchy, superseding older versions and
        optionally syncing departments and roles into relational database tables.
        """
        enterprise = await self._verify_enterprise_ownership(enterprise_id, user_id)
        org_rec = await self.get_organization(enterprise_id, org_id, user_id)

        now = datetime.now(timezone.utc)

        # 1. Supersede any currently approved orgs
        supersede_stmt = (
            update(OrganizationHierarchy)
            .where(
                OrganizationHierarchy.enterprise_id == enterprise_id,
                OrganizationHierarchy.status == OrgStatusEnum.APPROVED,
                OrganizationHierarchy.id != org_id,
            )
            .values(status=OrgStatusEnum.SUPERSEDED, updated_at=now)
        )
        await self.db.execute(supersede_stmt)

        # 2. Mark this org as APPROVED
        org_rec.status = OrgStatusEnum.APPROVED
        org_rec.approved_at = now
        org_rec.updated_at = now
        self.db.add(org_rec)

        # 3. Synchronize departments & roles to relational database tables
        if sync_to_departments:
            org_data = org_rec.org_data
            departments_data = org_data.get("departments", [])
            roles_data = org_data.get("roles", [])

            dept_map: Dict[str, Department] = {}

            # Create or update departments
            for d in departments_data:
                code = d.get("code", "").strip().upper()
                if not code:
                    continue

                stmt = select(Department).where(
                    Department.enterprise_id == enterprise.id,
                    Department.code == code,
                )
                existing_dept = (await self.db.execute(stmt)).scalar_one_or_none()

                budget_share = (d.get("budget_percentage", 0.0) / 100.0) * float(enterprise.global_budget_cap or 5000.0)

                if existing_dept:
                    existing_dept.name = d.get("name", existing_dept.name)
                    existing_dept.description = d.get("purpose", existing_dept.description)
                    existing_dept.budget_allocated = budget_share
                    self.db.add(existing_dept)
                    dept_map[code] = existing_dept
                else:
                    new_dept = Department(
                        enterprise_id=enterprise.id,
                        code=code,
                        name=d.get("name", code),
                        description=d.get("purpose", ""),
                        budget_allocated=budget_share,
                        is_active=True,
                    )
                    self.db.add(new_dept)
                    await self.db.flush()
                    dept_map[code] = new_dept

            # Sync roles into department_roles
            for r in roles_data:
                dept_code = r.get("department_code", "").strip().upper()
                target_dept = dept_map.get(dept_code)

                # If role has no explicit department, assign to first available department or create LEADERSHIP
                if not target_dept and dept_map:
                    target_dept = list(dept_map.values())[0]

                if target_dept:
                    # Check if role title exists under this department
                    role_title = r.get("title", r.get("role_id"))
                    stmt = select(DepartmentRole).where(
                        DepartmentRole.department_id == target_dept.id,
                        DepartmentRole.title == role_title,
                    )
                    existing_role = (await self.db.execute(stmt)).scalar_one_or_none()

                    if not existing_role:
                        new_role = DepartmentRole(
                            department_id=target_dept.id,
                            title=role_title,
                            level=r.get("level", "OPERATIONAL"),
                            responsibilities="\n".join(r.get("responsibilities", [])),
                            allowed_tools=r.get("tools", []),
                        )
                        self.db.add(new_role)

        await self.db.commit()
        await self.db.refresh(org_rec)
        return org_rec

    async def build_react_flow_graph(
        self,
        enterprise_id: uuid.UUID,
        org_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> ReactFlowOrgGraph:
        """Compute structured hierarchical layout coordinates for React Flow visualization."""
        org_rec = await self.get_organization(enterprise_id, org_id, user_id)
        org_data = org_rec.org_data
        roles = org_data.get("roles", [])
        departments = org_data.get("departments", [])

        if not roles:
            return ReactFlowOrgGraph(nodes=[], edges=[], root_role_id="", total_roles=0, total_departments=0)

        # 1. Build children map and find root
        children_map: Dict[str, List[str]] = {}
        role_lookup: Dict[str, Dict[str, Any]] = {}
        root_role_id = ""

        for r in roles:
            rid = r["role_id"]
            role_lookup[rid] = r
            children_map[rid] = []

        for r in roles:
            rid = r["role_id"]
            parent_id = r.get("reports_to")
            if not parent_id:
                root_role_id = rid
            else:
                if parent_id in children_map:
                    children_map[parent_id].append(rid)

        # 2. Compute tree depth levels using BFS
        depth_levels: Dict[int, List[str]] = {}
        node_depth: Dict[str, int] = {}

        queue = [(root_role_id, 0)]
        while queue:
            curr_id, depth = queue.pop(0)
            node_depth[curr_id] = depth
            depth_levels.setdefault(depth, []).append(curr_id)

            for child in children_map.get(curr_id, []):
                queue.append((child, depth + 1))

        # 3. Generate layout coordinates
        VERTICAL_SPACING = 160
        HORIZONTAL_SPACING = 280
        nodes: List[ReactFlowNode] = []

        for depth, node_ids in depth_levels.items():
            total_nodes_in_level = len(node_ids)
            level_width = total_nodes_in_level * HORIZONTAL_SPACING
            start_x = 500 - (level_width / 2)

            for idx, nid in enumerate(node_ids):
                r = role_lookup[nid]
                pos_x = start_x + (idx * HORIZONTAL_SPACING)
                pos_y = 60 + (depth * VERTICAL_SPACING)

                nodes.append(
                    ReactFlowNode(
                        id=nid,
                        type="orgRoleNode",
                        position=ReactFlowPosition(x=pos_x, y=pos_y),
                        data={
                            "role_id": r["role_id"],
                            "title": r["title"],
                            "department_code": r.get("department_code", "EXECUTIVE"),
                            "level": r.get("level", "OPERATIONAL"),
                            "reports_to": r.get("reports_to"),
                            "responsibilities": r.get("responsibilities", []),
                            "tools": r.get("tools", []),
                            "kpis": r.get("kpis", []),
                            "is_consolidated": r.get("is_consolidated", False),
                            "explanation": r.get("explanation", ""),
                        },
                    )
                )

        # 4. Generate edges
        edges: List[ReactFlowEdge] = []
        for r in roles:
            rid = r["role_id"]
            parent_id = r.get("reports_to")
            if parent_id:
                edges.append(
                    ReactFlowEdge(
                        id=f"e-{parent_id}-{rid}",
                        source=parent_id,
                        target=rid,
                        animated=True,
                        label=None,
                        style={"stroke": "#3B82F6", "strokeWidth": 2},
                    )
                )

        return ReactFlowOrgGraph(
            nodes=nodes,
            edges=edges,
            root_role_id=root_role_id,
            total_roles=len(roles),
            total_departments=len(departments),
        )
