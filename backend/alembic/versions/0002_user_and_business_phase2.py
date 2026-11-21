"""User Authentication and Multi-Business Ownership Schema

Revision ID: 0002_user_and_business_phase2
Revises: 0001_initial_core_schema
Create Date: 2026-11-15 20:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0002_user_and_business_phase2"
down_revision: Union[str, None] = "0001_initial_core_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Create Users Table
    op.create_table(
        "users",
        sa.Column("id", sa.CHAR(36), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(255), nullable=False),
        sa.Column("avatar_url", sa.String(512), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_users_email", "users", ["email"])

    # 2. Add owner_id and business profile columns to enterprises
    op.add_column("enterprises", sa.Column("owner_id", sa.CHAR(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True))
    op.add_column("enterprises", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("enterprises", sa.Column("stage", sa.String(50), server_default="MVP", nullable=False))
    op.add_column("enterprises", sa.Column("industry", sa.String(100), server_default="Technology / SaaS", nullable=False))
    op.add_column("enterprises", sa.Column("goals", sa.JSON(), server_default="[]", nullable=False))
    op.create_index("idx_enterprises_owner_id", "enterprises", ["owner_id"])


def downgrade() -> None:
    op.drop_index("idx_enterprises_owner_id", "enterprises")
    op.drop_column("enterprises", "goals")
    op.drop_column("enterprises", "industry")
    op.drop_column("enterprises", "stage")
    op.drop_column("enterprises", "description")
    op.drop_column("enterprises", "owner_id")
    op.drop_index("idx_users_email", "users")
    op.drop_table("users")
