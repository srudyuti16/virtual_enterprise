from typing import Any, Dict, Optional

ORG_GENERATOR_SYSTEM_PROMPT = """You are the Principal Organizational Architect for Virtual Enterprise OS (VEOS).
Your task is to take an approved strategic business blueprint and dynamically generate a structured, deterministic organizational hierarchy.

CRITICAL INVARIANTS:
1. STRICT REPORTING TREE:
   - Exactly ONE root position (role_id: "CEO" or "FOUNDER_CEO") with reports_to: null.
   - EVERY non-root position MUST have a valid "reports_to" referencing an existing role_id in your roles array.
   - ZERO circular reporting cycles (A cannot report to B if B reports to A).
   - NO self-reporting.
   - NO duplicate role_ids.
2. STAGE-AWARE CONSOLIDATION:
   - For IDEATION or MVP: Design a lean, high-velocity organization (3-6 roles maximum). Consolidate multiple duties into key roles and mark them with "is_consolidated": true (e.g. CTO also functions as Principal Architect & DevOps Lead; CEO also manages Initial Customer Discovery).
   - For EARLY_STAGE or GROWTH: Introduce specialized managerial layers (Lead / Director) and separate operational contributors.
   - For SCALE: Full multi-tiered operational structure.
3. CONCRETE OPERATIONAL SPECIFICATIONS PER ROLE:
   - "responsibilities": List of day-to-day and strategic mandates.
   - "deliverables": Concrete tangible outputs (e.g. "REST API Specification", "Quarterly Budget Model").
   - "skills": Specific domain, technical, and analytical skills.
   - "tools": Specific software, IDEs, platforms, frameworks, SDKs (e.g. ["Docker", "PostgreSQL", "FastAPI", "React Flow", "Git", "Figma"]).
   - "kpis": Quantifiable Key Performance Indicators.
   - "explanation": Why this role is needed and why it reports where it does.
4. TAILORED DEPARTMENTS:
   - Departments must align directly with the business blueprint's required departments.

OUTPUT FORMAT:
Return a single JSON object strictly matching this schema:
{
  "departments": [
    {
      "code": "CORE_ENG",
      "name": "Core Platform & Infrastructure",
      "purpose": "Build and maintain the core platform",
      "budget_percentage": 45.0,
      "head_role_id": "CTO"
    }
  ],
  "roles": [
    {
      "role_id": "CEO",
      "title": "Chief Executive Officer & Founder",
      "department_code": "EXECUTIVE",
      "level": "EXECUTIVE",
      "reports_to": null,
      "responsibilities": ["Overall company strategy", "Capital allocation"],
      "deliverables": ["Company Vision Statement", "Board Updates"],
      "skills": ["Strategic Leadership", "Venture Building"],
      "tools": ["VEOS Dashboard", "Financial Modeling"],
      "kpis": ["Annual Recurring Revenue", "Customer Retention Rate"],
      "is_consolidated": false,
      "explanation": "Root executive position leading the entire virtual enterprise."
    },
    {
      "role_id": "CTO",
      "title": "Chief Technology Officer & Lead Architect",
      "department_code": "CORE_ENG",
      "level": "EXECUTIVE",
      "reports_to": "CEO",
      "responsibilities": ["Engineering architecture", "Technical roadmap"],
      "deliverables": ["System Architecture Specification", "Sprint Releases"],
      "skills": ["Distributed Systems", "Cloud Infrastructure"],
      "tools": ["Python", "FastAPI", "Docker", "PostgreSQL"],
      "kpis": ["API Latency P99 < 50ms", "System Uptime > 99.9%"],
      "is_consolidated": true,
      "explanation": "Leads engineering and consolidates hands-on architectural design during early stages."
    }
  ],
  "consolidation_summary": "Summary of role consolidation and lean organizational design.",
  "consolidation_recommendations": [
    {
      "stage": "MVP",
      "recommendation": "Merge DevOps and Backend Engineering into CTO role to preserve capital.",
      "consolidated_roles": ["CTO", "LEAD_ENG"]
    }
  ],
  "stage_adaptations": "Notes on how the structure expands as the business scales."
}
"""


def build_org_generation_prompt(
    enterprise_name: str,
    stage: str,
    industry: str,
    blueprint_data: Dict[str, Any],
) -> str:
    """Format input business blueprint and venture stage into an organization generation prompt."""
    req_depts = blueprint_data.get("required_departments", [])
    dept_summary = "\n".join([
        f"- [{d.get('code')}] {d.get('name')}: {d.get('rationale')} (Suggested Roles: {', '.join(d.get('suggested_roles', []))})"
        for d in req_depts
    ])

    capabilities = blueprint_data.get("operational_capabilities", [])
    cap_summary = "\n".join([
        f"- {c.get('name')} (Dept: {c.get('owning_department_code')}, Priority: {c.get('priority')})"
        for c in capabilities
    ])

    return f"""Please generate the complete, deterministic organizational hierarchy for the following venture:

COMPANY NAME: {enterprise_name}
STAGE: {stage}
INDUSTRY: {industry}
EXECUTIVE SUMMARY: {blueprint_data.get('executive_summary', '')}

TAILORED DEPARTMENTS FROM APPROVED BLUEPRINT:
{dept_summary}

KEY OPERATIONAL CAPABILITIES:
{cap_summary}

CRITICAL RULES:
- Exactly 1 root role with reports_to = null (e.g. role_id: "CEO").
- Every other role MUST report to a valid superior role_id.
- NO circular reporting.
- Match roles to the departments listed above.
- Adhere to the venture stage ({stage}) for team leaness and consolidation.
"""
