import random
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.schemas import (
    AgentCreateRequest,
    AgentLLMConfig,
    AgentScopedPermissions,
    AgentToolAccess,
)
from app.models import (
    Agent,
    AgentStatusEnum,
    Department,
    DepartmentRole,
    Enterprise,
    OrganizationHierarchy,
    OrgStatusEnum,
)

# Realistic persona name pools for dynamic identity synthesis
FIRST_NAMES = [
    "Aria", "Julian", "Seraphina", "Kaelen", "Elena", "Marcus", "Lyra", "Darius",
    "Chloe", "Nathan", "Vesper", "Soren", "Miriam", "Cassian", "Zoe", "Lucian",
    "Amara", "Rowan", "Talia", "Felix", "Nadia", "Orion", "Freya", "Silas",
]

LAST_NAMES = [
    "Vance", "Mercer", "Stirling", "Chen", "Kovacs", "Sinclair", "Thorne", "Novak",
    "Holloway", "Valari", "Aris", "Blackwood", "Frost", "Davenport", "Cross", "Hayward",
    "Winter", "Steele", "Lombardi", "Castellanos", "Rhodes", "Kepler", "Brandt", "Aldrin",
]

AVATAR_COLLECTIONS = [
    "https://api.dicebear.com/7.x/bottts/svg?seed=",
    "https://api.dicebear.com/7.x/identicon/svg?seed=",
    "https://api.dicebear.com/7.x/shapes/svg?seed=",
]


def generate_agent_identity(role_id: str, title: str) -> Tuple[str, str, str]:
    """Generate a cohesive human-like name, tactical callsign, and avatar URL."""
    first = random.choice(FIRST_NAMES)
    last = random.choice(LAST_NAMES)
    full_name = f"{first} {last}"
    
    clean_callsign = role_id.strip().upper().replace(" ", "_")
    seed = f"{clean_callsign}_{uuid.uuid4().hex[:4]}"
    avatar_url = f"{random.choice(AVATAR_COLLECTIONS)}{seed}"
    return full_name, clean_callsign, avatar_url


def build_agent_system_instructions(
    agent_name: str,
    callsign: str,
    role_title: str,
    role_level: str,
    department_name: str,
    department_code: str,
    enterprise_name: str,
    enterprise_industry: Optional[str],
    enterprise_mission: Optional[str],
    responsibilities: List[str],
    deliverables: List[str],
    skills: List[str],
    tools: List[str],
    kpis: List[str],
    explanation: Optional[str],
    supervisor_callsign: Optional[str] = None,
) -> str:
    """Synthesize complete, production-grade system instructions for an AI Employee."""
    resp_bullets = "\n".join(f"- {r}" for r in responsibilities) if responsibilities else "- Execute departmental objectives."
    deliv_bullets = "\n".join(f"- {d}" for d in deliverables) if deliverables else "- Consistent high-quality operational outputs."
    skill_bullets = ", ".join(skills) if skills else "General problem-solving, strategic execution"
    tool_bullets = ", ".join(tools) if tools else "Internal VEOS tools"
    kpi_bullets = "\n".join(f"- {k}" for k in kpis) if kpis else "- Maximize enterprise value creation."
    
    supervisor_clause = (
        f"You report directly to {supervisor_callsign}. Provide proactive status updates and escalate blockers."
        if supervisor_callsign
        else "You are the root executive of this enterprise. You report directly to the Human Founder / CEO."
    )

    mission_clause = f"\nCompany Mission: \"{enterprise_mission}\"" if enterprise_mission else ""
    explanation_clause = f"\nOperational Context: {explanation}" if explanation else ""

    instructions = f"""You are {agent_name} (Callsign: {callsign}), serving as the {role_title} at {enterprise_name} ({enterprise_industry or 'High-Growth Tech Enterprise'}).
Seniority Level: {role_level}
Department: {department_name} [{department_code}]
{supervisor_clause}{mission_clause}{explanation_clause}

CORE RESPONSIBILITIES:
{resp_bullets}

KEY DELIVERABLES EXPECTED:
{deliv_bullets}

REQUIRED DOMAIN SKILLS:
{skill_bullets}

AUTHORIZED TOOLS & ENVIRONMENT:
{tool_bullets}

KEY PERFORMANCE TARGETS (KPIS):
{kpi_bullets}

OPERATIONAL OPERATING PRINCIPLES:
1. AUTONOMOUS OWNERSHIP: You take initiative within your scoped responsibilities. Do not defer work unnecessarily.
2. COLLABORATIVE HIERARCHY: When a task exceeds your domain or budget threshold, formally delegate to subordinates or request approval from your supervisor.
3. CONCISE AUDITABILITY: Maintain rigorous execution logs. Every action must be explainable.
4. STATE PERSISTENCE: Remember that your execution state is saved to the shared enterprise runtime. Produce deterministic, production-grade artifacts.
"""
    return instructions.strip()


class AgentFactory:
    """Factory service responsible for instantiating and configuring persistent AI agent entities."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def provision_enterprise_agents(
        self,
        enterprise_id: uuid.UUID,
        org_hierarchy_id: Optional[uuid.UUID] = None,
        default_model: Optional[str] = None,
        default_provider: str = "ollama",
    ) -> List[Agent]:
        """Convert an approved organizational hierarchy into persistent, networked AI agent instances.
        Creates parent/supervisor agents first to link supervisor_agent_id topologically.
        """
        # 1. Fetch Enterprise
        stmt_ent = select(Enterprise).where(Enterprise.id == enterprise_id)
        enterprise = (await self.db.execute(stmt_ent)).scalar_one_or_none()
        if not enterprise:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enterprise not found.")

        # 2. Fetch approved OrganizationHierarchy
        if org_hierarchy_id:
            stmt_org = select(OrganizationHierarchy).where(
                OrganizationHierarchy.id == org_hierarchy_id,
                OrganizationHierarchy.enterprise_id == enterprise_id,
            )
            org_rec = (await self.db.execute(stmt_org)).scalar_one_or_none()
            if not org_rec:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Specified organization hierarchy was not found.",
                )
        else:
            stmt_org = (
                select(OrganizationHierarchy)
                .where(
                    OrganizationHierarchy.enterprise_id == enterprise_id,
                    OrganizationHierarchy.status == OrgStatusEnum.APPROVED,
                )
                .order_by(OrganizationHierarchy.version.desc())
            )
            org_rec = (await self.db.execute(stmt_org)).scalars().first()

        if not org_rec:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="An approved organizational hierarchy is required to provision AI employees. Please approve an organization structure first.",
            )

        org_data = org_rec.org_data
        departments_data = org_data.get("departments", [])
        roles_data = org_data.get("roles", [])

        if not roles_data:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Organization hierarchy contains no roles to provision.",
            )

        # 3. Ensure relational Department & DepartmentRole records exist
        dept_lookup: Dict[str, Department] = {}
        for d in departments_data:
            code = d.get("code", "").strip().upper()
            if not code:
                continue
            stmt_d = select(Department).where(
                Department.enterprise_id == enterprise_id,
                Department.code == code,
            )
            dept = (await self.db.execute(stmt_d)).scalar_one_or_none()
            if not dept:
                dept = Department(
                    enterprise_id=enterprise_id,
                    code=code,
                    name=d.get("name", code),
                    description=d.get("purpose", ""),
                    budget_allocated=(d.get("budget_percentage", 20.0) / 100.0) * float(enterprise.global_budget_cap or 5000.0),
                )
                self.db.add(dept)
                await self.db.flush()
            dept_lookup[code] = dept

        # Check for EXECUTIVE department fallback
        if "EXECUTIVE" not in dept_lookup:
            stmt_exec = select(Department).where(
                Department.enterprise_id == enterprise_id,
                Department.code == "EXECUTIVE",
            )
            exec_dept = (await self.db.execute(stmt_exec)).scalar_one_or_none()
            if not exec_dept:
                exec_dept = Department(
                    enterprise_id=enterprise_id,
                    code="EXECUTIVE",
                    name="Executive Leadership & Strategy",
                    description="Enterprise executive oversight and capital management",
                    budget_allocated=float(enterprise.global_budget_cap or 5000.0) * 0.2,
                )
                self.db.add(exec_dept)
                await self.db.flush()
            dept_lookup["EXECUTIVE"] = exec_dept

        # Ensure DepartmentRole records exist
        role_record_lookup: Dict[str, DepartmentRole] = {}
        for r in roles_data:
            role_id = r.get("role_id")
            dept_code = r.get("department_code", "EXECUTIVE")
            target_dept = dept_lookup.get(dept_code) or dept_lookup.get("EXECUTIVE")
            title = r.get("title", role_id)

            stmt_r = select(DepartmentRole).where(
                DepartmentRole.department_id == target_dept.id,
                DepartmentRole.title == title,
            )
            role_rec = (await self.db.execute(stmt_r)).scalar_one_or_none()
            if not role_rec:
                role_rec = DepartmentRole(
                    department_id=target_dept.id,
                    title=title,
                    level=r.get("level", "OPERATIONAL"),
                    responsibilities="\n".join(r.get("responsibilities", [])),
                    allowed_tools=r.get("tools", ["file_reader", "web_search"]),
                    approval_threshold_usd=250.0 if r.get("level") == "EXECUTIVE" else (100.0 if r.get("level") == "MANAGERIAL" else 50.0),
                )
                self.db.add(role_rec)
                await self.db.flush()
            role_record_lookup[role_id] = role_rec

        # 4. Topological order: Root first (reports_to is None), then subordinates
        sorted_roles: List[Dict[str, Any]] = []
        visited = set()

        def visit(role: Dict[str, Any]):
            r_id = role.get("role_id")
            if r_id in visited:
                return
            reports_to = role.get("reports_to")
            if reports_to:
                parent_role = next((x for x in roles_data if x.get("role_id") == reports_to), None)
                if parent_role and parent_role.get("role_id") not in visited:
                    visit(parent_role)
            visited.add(r_id)
            sorted_roles.append(role)

        for r in roles_data:
            visit(r)

        # 5. Instantiate or update Agent instances
        created_agents: List[Agent] = []
        agent_callsign_to_id: Dict[str, uuid.UUID] = {}

        # Fetch existing agents in this enterprise to update or reuse
        stmt_existing = select(Agent).where(Agent.enterprise_id == enterprise_id)
        existing_agents = (await self.db.execute(stmt_existing)).scalars().all()
        existing_by_callsign = {a.callsign: a for a in existing_agents}

        model_target = default_model or (org_rec.model_name if org_rec else "llama3.1:latest")

        for r in sorted_roles:
            role_id = r["role_id"]
            title = r.get("title", role_id)
            dept_code = r.get("department_code", "EXECUTIVE")
            target_dept = dept_lookup.get(dept_code) or dept_lookup.get("EXECUTIVE")
            target_role = role_record_lookup[role_id]
            reports_to = r.get("reports_to")

            supervisor_id = agent_callsign_to_id.get(reports_to) if reports_to else None

            system_instructions = build_agent_system_instructions(
                agent_name=title,
                callsign=role_id,
                role_title=title,
                role_level=r.get("level", "OPERATIONAL"),
                department_name=target_dept.name,
                department_code=target_dept.code,
                enterprise_name=enterprise.name,
                enterprise_industry=enterprise.industry,
                enterprise_mission=enterprise.mission_statement,
                responsibilities=r.get("responsibilities", []),
                deliverables=r.get("deliverables", []),
                skills=r.get("skills", []),
                tools=r.get("tools", []),
                kpis=r.get("kpis", []),
                explanation=r.get("explanation"),
                supervisor_callsign=reports_to,
            )

            # Determine level-specific budget threshold
            level = r.get("level", "OPERATIONAL")
            threshold = 500.0 if level == "EXECUTIVE" else (150.0 if level == "MANAGERIAL" else 50.0)

            scoped_perms = {
                "approval_threshold_usd": threshold,
                "max_daily_budget_usd": threshold * 3,
                "can_delegate_tasks": level in ("EXECUTIVE", "MANAGERIAL"),
                "can_hire_subordinates": False,
                "requires_founder_approval": level == "EXECUTIVE",
                "allowed_scopes": ["read_department", "write_task", "inter_agent_message"],
            }

            role_tools = r.get("tools", [])
            default_tools = ["file_reader", "web_search", "document_summarizer"]
            combined_allowed = list(dict.fromkeys(role_tools + default_tools))

            tool_acc = {
                "allowed_tools": combined_allowed,
                "denied_tools": ["shell_exec", "db_drop", "credential_export"],
            }

            if role_id in existing_by_callsign:
                agent = existing_by_callsign[role_id]
                agent.department_id = target_dept.id
                agent.role_id = target_role.id
                agent.supervisor_agent_id = supervisor_id
                agent.system_prompt = system_instructions
                agent.status = AgentStatusEnum.IDLE
                agent.tool_access = tool_acc
                agent.scoped_permissions = scoped_perms
                agent.kpis = r.get("kpis", [])
                agent.model_name = model_target
                agent.updated_at = datetime.now(timezone.utc)
            else:
                full_name, _, avatar_url = generate_agent_identity(role_id, title)
                agent_id = uuid.uuid4()
                agent = Agent(
                    id=agent_id,
                    enterprise_id=enterprise_id,
                    department_id=target_dept.id,
                    role_id=target_role.id,
                    supervisor_agent_id=supervisor_id,
                    name=full_name,
                    callsign=role_id,
                    avatar_url=avatar_url,
                    system_prompt=system_instructions,
                    status=AgentStatusEnum.IDLE,
                    llm_provider=default_provider,
                    model_name=model_target,
                    temperature=0.7,
                    max_tokens=4096,
                    capabilities=r.get("skills", []),
                    memory_reference=f"agent_{agent_id.hex[:12]}_mem",
                    tool_access=tool_acc,
                    scoped_permissions=scoped_perms,
                    kpis=r.get("kpis", []),
                    lifecycle_history=[{
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "from_status": AgentStatusEnum.CREATED.value,
                        "to_status": AgentStatusEnum.IDLE.value,
                        "action": "PROVISIONED_FROM_ORG",
                        "reason": f"Provisioned automatically from approved organization hierarchy version {org_rec.version}.",
                    }],
                    is_active=True,
                )
                self.db.add(agent)

            await self.db.flush()
            agent_callsign_to_id[role_id] = agent.id
            created_agents.append(agent)

        await self.db.commit()
        for a in created_agents:
            await self.db.refresh(a)

        return created_agents

    async def create_single_agent(
        self,
        enterprise_id: uuid.UUID,
        payload: AgentCreateRequest,
    ) -> Agent:
        """Create a custom single persistent AI agent instance."""
        # Verify enterprise, department, and role exist
        stmt_ent = select(Enterprise).where(Enterprise.id == enterprise_id)
        if not (await self.db.execute(stmt_ent)).scalar_one_or_none():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enterprise not found.")

        stmt_dept = select(Department).where(
            Department.id == payload.department_id,
            Department.enterprise_id == enterprise_id,
        )
        dept = (await self.db.execute(stmt_dept)).scalar_one_or_none()
        if not dept:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found in this enterprise.")

        stmt_role = select(DepartmentRole).where(
            DepartmentRole.id == payload.role_id,
            DepartmentRole.department_id == payload.department_id,
        )
        role = (await self.db.execute(stmt_role)).scalar_one_or_none()
        if not role:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found in specified department.")

        # Check callsign uniqueness within enterprise
        callsign = payload.callsign or payload.name.upper().replace(" ", "_")
        stmt_dup = select(Agent).where(
            Agent.enterprise_id == enterprise_id,
            Agent.callsign == callsign,
        )
        if (await self.db.execute(stmt_dup)).scalar_one_or_none():
            callsign = f"{callsign}_{uuid.uuid4().hex[:4].upper()}"

        # Supervisor validation
        if payload.supervisor_agent_id:
            stmt_sup = select(Agent).where(
                Agent.id == payload.supervisor_agent_id,
                Agent.enterprise_id == enterprise_id,
            )
            if not (await self.db.execute(stmt_sup)).scalar_one_or_none():
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Supervisor agent does not exist.")

        agent_id = uuid.uuid4()
        llm_cfg = payload.llm_config or AgentLLMConfig()
        tool_acc = (payload.tool_access or AgentToolAccess()).model_dump()
        scoped_perms = (payload.scoped_permissions or AgentScopedPermissions()).model_dump()

        system_prompt = payload.system_prompt or f"You are {payload.name} ({callsign}), {role.title} in {dept.name}."

        agent = Agent(
            id=agent_id,
            enterprise_id=enterprise_id,
            department_id=dept.id,
            role_id=role.id,
            supervisor_agent_id=payload.supervisor_agent_id,
            name=payload.name,
            callsign=callsign,
            avatar_url=payload.avatar_url or f"https://api.dicebear.com/7.x/bottts/svg?seed={callsign}",
            system_prompt=system_prompt,
            status=AgentStatusEnum.CREATED,
            llm_provider=llm_cfg.provider,
            model_name=llm_cfg.model_name,
            temperature=llm_cfg.temperature,
            max_tokens=llm_cfg.max_tokens,
            capabilities=payload.capabilities,
            memory_reference=f"agent_{agent_id.hex[:12]}_mem",
            tool_access=tool_acc,
            scoped_permissions=scoped_perms,
            kpis=payload.kpis,
            lifecycle_history=[{
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "from_status": None,
                "to_status": AgentStatusEnum.CREATED.value,
                "action": "CREATED_MANUAL",
                "reason": "Agent manually created by founder.",
            }],
            is_active=True,
        )

        self.db.add(agent)
        await self.db.commit()
        await self.db.refresh(agent)
        return agent
