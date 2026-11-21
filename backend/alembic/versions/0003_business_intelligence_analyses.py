"""Business Intelligence Analyses and Versioning

Revision ID: 0003_business_intelligence_analyses
Revises: 0002_user_and_business_phase2
Create Date: 2026-11-15 21:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0003_business_intelligence_analyses"
down_revision: Union[str, None] = "0002_user_and_business_phase2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "business_analyses",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), sa.ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("status", sa.String(50), server_default="GENERATED", nullable=False),
        sa.Column("blueprint_data", sa.JSON(), nullable=False),
        sa.Column("founder_modifications", sa.JSON(), server_default="{}", nullable=False),
        sa.Column("llm_provider", sa.String(50), server_default="ollama", nullable=False),
        sa.Column("model_name", sa.String(100), server_default="llama3.1:latest", nullable=False),
        sa.Column("prompt_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("completion_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("enterprise_id", "version", name="uq_enterprise_analysis_version"),
    )
    op.create_index("idx_business_analyses_enterprise", "business_analyses", ["enterprise_id"])
    op.create_index("idx_business_analyses_status", "business_analyses", ["status"])


def downgrade() -> None:
    op.drop_index("idx_business_analyses_status", "business_analyses")
    op.drop_index("idx_business_analyses_enterprise", "business_analyses")
    op.drop_table("business_analyses")
