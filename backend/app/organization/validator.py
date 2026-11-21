from typing import Dict, List, Optional, Set
from app.organization.schemas import OrgRole, StructuredOrgHierarchy


class HierarchyValidationError(ValueError):
    """Raised when an organizational hierarchy violates consistency, reporting, or acyclicity invariants."""
    pass


def validate_org_hierarchy(org: StructuredOrgHierarchy) -> None:
    """Rigorous validator for organizational hierarchy consistency:
    1. Enforces uniqueness of all role identifiers.
    2. Enforces exactly ONE root position with reports_to=None (typically CEO).
    3. Enforces that all non-root positions reference an existing role.
    4. Prohibits self-reporting (A reports to A).
    5. Detects and prohibits all circular reporting cycles (A -> B -> A, etc.).
    6. Ensures all positions are transitively connected to the root position.
    """
    if not org.roles:
        raise HierarchyValidationError("Organizational hierarchy must contain at least one role (the root executive).")

    # 1. Check for Duplicate Role IDs
    seen_role_ids: Set[str] = set()
    roles_by_id: Dict[str, OrgRole] = {}

    for r in org.roles:
        clean_id = r.role_id.strip().upper()
        if clean_id in seen_role_ids:
            raise HierarchyValidationError(
                f"Duplicate role ID detected: '{clean_id}'. Each role must have a globally unique identifier."
            )
        seen_role_ids.add(clean_id)
        roles_by_id[clean_id] = r

    # 2. Check for Root Positions (reports_to is None or empty)
    root_roles: List[OrgRole] = []
    for r in org.roles:
        reports_to = r.reports_to.strip().upper() if r.reports_to else None
        if reports_to is None or reports_to == "":
            root_roles.append(r)

    if len(root_roles) == 0:
        raise HierarchyValidationError(
            "Invalid organizational hierarchy: No root position found. Exactly one position (e.g. CEO) must have reports_to=None."
        )

    if len(root_roles) > 1:
        root_ids = [r.role_id for r in root_roles]
        raise HierarchyValidationError(
            f"Invalid organizational hierarchy: Multiple root positions detected: {root_ids}. Exactly one root position is allowed."
        )

    root_id = root_roles[0].role_id.strip().upper()

    # 3. Check Reporting Targets & Self-Reporting
    for r in org.roles:
        clean_id = r.role_id.strip().upper()
        reports_to = r.reports_to.strip().upper() if r.reports_to else None

        if reports_to is not None:
            # Self-reporting check
            if reports_to == clean_id:
                raise HierarchyValidationError(
                    f"Circular self-reporting detected: Role '{clean_id}' cannot report to itself."
                )

            # Target exists check
            if reports_to not in roles_by_id:
                raise HierarchyValidationError(
                    f"Invalid reporting relationship: Role '{clean_id}' reports to non-existent role '{reports_to}'."
                )

    # 4. Circular Reporting & Cycle Detection via DFS
    # Graph maps: role_id -> reports_to
    # For every role, traverse upwards to verify it terminates at root_id without revisiting any node.
    for r in org.roles:
        current_id = r.role_id.strip().upper()
        visited_in_path: List[str] = [current_id]
        visited_set: Set[str] = {current_id}

        curr = roles_by_id[current_id]
        while curr.reports_to:
            parent_id = curr.reports_to.strip().upper()

            if parent_id in visited_set:
                cycle_start_idx = visited_in_path.index(parent_id)
                cycle_path = visited_in_path[cycle_start_idx:] + [parent_id]
                raise HierarchyValidationError(
                    f"Circular reporting relationship detected: {' -> '.join(cycle_path)}."
                )

            visited_in_path.append(parent_id)
            visited_set.add(parent_id)

            if parent_id == root_id:
                break

            curr = roles_by_id[parent_id]

        # 5. Connectivity verification: Every node must be able to reach root_id
        if current_id != root_id and visited_in_path[-1] != root_id:
            raise HierarchyValidationError(
                f"Detached reporting hierarchy: Role '{current_id}' does not connect to the root position '{root_id}'."
            )
