"""Organization Hierarchies and Versioning

Revision ID: 0004_organization_hierarchies
Revises: 0003_business_intelligence_analyses
Create Date: 2026-11-15 21:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0004_organization_hierarchies"
down_revision: Union[str, None] = "0003_business_intelligence_analyses"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "organization_hierarchies",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("enterprise_id", sa.CHAR(36), sa.ForeignKey("enterprises.id", ondelete="CASCADE"), nullable=False),
        sa.Column("blueprint_id", sa.CHAR(36), sa.ForeignKey("business_analyses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("status", sa.String(50), server_default="GENERATED", nullable=False),
        sa.Column("org_data", sa.JSON(), nullable=False),
        sa.Column("founder_modifications", sa.JSON(), server_default="{}", nullable=False),
        sa.Column("llm_provider", sa.String(50), server_default="ollama", nullable=False),
        sa.Column("model_name", sa.String(100), server_default="llama3.1:latest", nullable=False),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("enterprise_id", "version", name="uq_enterprise_org_version"),
    )
    op.create_index("idx_org_hierarchies_enterprise", "organization_hierarchies", ["enterprise_id"])
    op.create_index("idx_org_hierarchies_status", "organization_hierarchies", ["status"])


def downgrade() -> None:
    op.drop_index("idx_org_hierarchies_status", "organization_hierarchies")
    op.drop_index("idx_org_hierarchies_enterprise", "organization_hierarchies")
    op.drop_table("organization_hierarchies")
