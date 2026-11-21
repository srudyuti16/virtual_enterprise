"""Initial Core Schema Migration

Revision ID: 0001_initial_core_schema
Revises: 
Create Date: 2026-11-15 20:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_core_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Enterprises
    op.create_table(
        "enterprises",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("slug", sa.String(100), nullable=False, unique=True),
        sa.Column("mission_statement", sa.Text(), nullable=True),
        sa.Column("founding_charter", sa.Text(), nullable=True),
        sa.Column("primary_currency", sa.String(3), server_default="USD", nullable=False),
        sa.Column("global_budget_cap", sa.Numeric(14, 2), server_default="0.00", nullable=False),
        sa.Column("current_burn", sa.Numeric(14, 2), server_default="0.00", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("settings", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_enterprises_slug", "enterprises", ["slug"])

    # 2. Departments
    op.create_table(
        "departments",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), sa.ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False),
        sa.Column("code", sa.String(50), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("budget_allocated", sa.Numeric(12, 2), server_default="0.00", nullable=False),
        sa.Column("budget_spent", sa.Numeric(12, 2), server_default="0.00", nullable=False),
        sa.Column("color_hex", sa.String(7), server_default="#3B82F6", nullable=False),
        sa.Column("office_zone", sa.JSON(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("metadata", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("enterprise_id", "code", name="uq_enterprise_department_code"),
    )
    op.create_index("idx_departments_enterprise_id", "departments", ["enterprise_id"])

    # 3. Department Roles
    op.create_table(
        "department_roles",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("department_id", sa.CHAR(36), sa.ForeignKey("departments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("level", sa.String(50), server_default="INDIVIDUAL_CONTRIBUTOR", nullable=False),
        sa.Column("responsibilities", sa.Text(), nullable=True),
        sa.Column("allowed_tools", sa.JSON(), nullable=False),
        sa.Column("denied_tools", sa.JSON(), nullable=False),
        sa.Column("approval_threshold_usd", sa.Numeric(8, 2), server_default="50.00", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_department_roles_dept", "department_roles", ["department_id"])

    # 4. Agents
    op.create_table(
        "agents",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), sa.ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False),
        sa.Column("department_id", sa.CHAR(36), sa.ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("role_id", sa.CHAR(36), sa.ForeignKey("department_roles.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("supervisor_agent_id", sa.CHAR(36), sa.ForeignKey("agents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("avatar_url", sa.String(512), nullable=True),
        sa.Column("sprite_config", sa.JSON(), nullable=False),
        sa.Column("system_prompt", sa.Text(), nullable=False),
        sa.Column("status", sa.String(50), server_default="CREATED", nullable=False),
        sa.Column("llm_provider", sa.String(50), server_default="ollama", nullable=False),
        sa.Column("model_name", sa.String(100), server_default="llama3.1:latest", nullable=False),
        sa.Column("temperature", sa.Numeric(3, 2), server_default="0.70", nullable=False),
        sa.Column("max_tokens", sa.Integer(), server_default="4096", nullable=False),
        sa.Column("capabilities", sa.JSON(), nullable=False),
        sa.Column("current_task_id", sa.CHAR(36), nullable=True),
        sa.Column("total_tokens_consumed", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("total_cost_accrued", sa.Numeric(10, 4), server_default="0.0000", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_agents_enterprise", "agents", ["enterprise_id"])
    op.create_index("idx_agents_dept", "agents", ["department_id"])
    op.create_index("idx_agents_status", "agents", ["status"])

    # 5. Agent Checkpoints
    op.create_table(
        "agent_checkpoints",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("agent_id", sa.CHAR(36), sa.ForeignKey("agents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("task_id", sa.CHAR(36), nullable=True),
        sa.Column("thread_id", sa.String(255), nullable=False),
        sa.Column("checkpoint_id", sa.String(255), nullable=False),
        sa.Column("parent_checkpoint_id", sa.String(255), nullable=True),
        sa.Column("node_name", sa.String(100), nullable=False),
        sa.Column("state_blob", sa.JSON(), nullable=False),
        sa.Column("metadata", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("agent_id", "thread_id", "checkpoint_id", name="uq_agent_thread_checkpoint"),
    )
    op.create_index("idx_agent_checkpoints_lookup", "agent_checkpoints", ["agent_id", "thread_id"])

    # 6. Tasks
    op.create_table(
        "tasks",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), sa.ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False),
        sa.Column("department_id", sa.CHAR(36), sa.ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("parent_task_id", sa.CHAR(36), sa.ForeignKey("tasks.id", ondelete="CASCADE"), nullable=True),
        sa.Column("assigned_agent_id", sa.CHAR(36), sa.ForeignKey("agents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_by_actor_type", sa.String(50), server_default="CEO", nullable=False),
        sa.Column("created_by_actor_id", sa.CHAR(36), nullable=False),
        sa.Column("title", sa.String(512), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("status", sa.String(50), server_default="BACKLOG", nullable=False),
        sa.Column("priority", sa.String(50), server_default="MEDIUM", nullable=False),
        sa.Column("depth", sa.Integer(), server_default="0", nullable=False),
        sa.Column("input_artifacts", sa.JSON(), nullable=False),
        sa.Column("output_artifacts", sa.JSON(), nullable=False),
        sa.Column("error_details", sa.JSON(), nullable=True),
        sa.Column("deadline", sa.DateTime(timezone=True), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_tasks_enterprise", "tasks", ["enterprise_id"])
    op.create_index("idx_tasks_dept", "tasks", ["department_id"])
    op.create_index("idx_tasks_status", "tasks", ["status"])

    # 7. Task Dependencies
    op.create_table(
        "task_dependencies",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("task_id", sa.CHAR(36), sa.ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("depends_on_task_id", sa.CHAR(36), sa.ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("dependency_type", sa.String(50), server_default="BLOCKING", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("task_id", "depends_on_task_id", name="uq_task_dependency"),
        sa.CheckConstraint("task_id != depends_on_task_id", name="chk_no_self_dependency"),
    )

    # 8. Task Executions
    op.create_table(
        "task_executions",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("task_id", sa.CHAR(36), sa.ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("agent_id", sa.CHAR(36), sa.ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("run_number", sa.Integer(), server_default="1", nullable=False),
        sa.Column("status", sa.String(50), server_default="IN_PROGRESS", nullable=False),
        sa.Column("langgraph_thread_id", sa.String(255), nullable=False),
        sa.Column("prompt_tokens", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("completion_tokens", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("execution_duration_ms", sa.BigInteger(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("task_id", "run_number", name="uq_task_run"),
    )

    # 9. Governance Approvals
    op.create_table(
        "governance_approvals",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), sa.ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False),
        sa.Column("task_execution_id", sa.CHAR(36), sa.ForeignKey("task_executions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("agent_id", sa.CHAR(36), sa.ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("action_type", sa.String(100), nullable=False),
        sa.Column("action_description", sa.Text(), nullable=False),
        sa.Column("proposed_payload", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(50), server_default="PENDING", nullable=False),
        sa.Column("ceo_comment", sa.Text(), nullable=True),
        sa.Column("modified_payload", sa.JSON(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_gov_approvals_status", "governance_approvals", ["status"])

    # 10. Agent Messages
    op.create_table(
        "agent_messages",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), sa.ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False),
        sa.Column("task_id", sa.CHAR(36), sa.ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True),
        sa.Column("department_id", sa.CHAR(36), sa.ForeignKey("departments.id", ondelete="SET NULL"), nullable=True),
        sa.Column("scope", sa.String(50), server_default="DIRECT", nullable=False),
        sa.Column("sender_type", sa.String(50), nullable=False),
        sa.Column("sender_id", sa.CHAR(36), nullable=False),
        sa.Column("recipient_type", sa.String(50), nullable=True),
        sa.Column("recipient_id", sa.CHAR(36), nullable=True),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("structured_data", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # 11. Audit Logs
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), nullable=False),
        sa.Column("actor_type", sa.String(50), nullable=False),
        sa.Column("actor_id", sa.CHAR(36), nullable=False),
        sa.Column("entity_type", sa.String(100), nullable=False),
        sa.Column("entity_id", sa.CHAR(36), nullable=False),
        sa.Column("action", sa.String(100), nullable=False),
        sa.Column("before_state", sa.JSON(), nullable=True),
        sa.Column("after_state", sa.JSON(), nullable=True),
        sa.Column("trace_id", sa.String(128), nullable=True),
        sa.Column("ip_address", sa.String(45), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_audit_logs_enterprise", "audit_logs", ["enterprise_id"])
    op.create_index("idx_audit_logs_entity", "audit_logs", ["entity_type", "entity_id"])

    # 12. LLM Usage Ledgers
    op.create_table(
        "llm_usage_ledgers",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), sa.ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False),
        sa.Column("agent_id", sa.CHAR(36), sa.ForeignKey("agents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("task_execution_id", sa.CHAR(36), sa.ForeignKey("task_executions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("provider", sa.String(50), nullable=False),
        sa.Column("model_name", sa.String(100), nullable=False),
        sa.Column("prompt_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("completion_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("total_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("cost_usd", sa.Numeric(10, 6), server_default="0.000000", nullable=False),
        sa.Column("latency_ms", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_llm_usage_agent", "llm_usage_ledgers", ["agent_id"])
    op.create_index("idx_llm_usage_enterprise", "llm_usage_ledgers", ["enterprise_id"])


def downgrade() -> None:
    op.drop_table("llm_usage_ledgers")
    op.drop_table("audit_logs")
    op.drop_table("agent_messages")
    op.drop_table("governance_approvals")
    op.drop_table("task_executions")
    op.drop_table("task_dependencies")
    op.drop_table("tasks")
    op.drop_table("agent_checkpoints")
    op.drop_table("agents")
    op.drop_table("department_roles")
    op.drop_table("departments")
    op.drop_table("enterprises")
