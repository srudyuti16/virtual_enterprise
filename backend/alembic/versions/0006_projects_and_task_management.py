"""Add projects and task management enhancement

Revision ID: 0006
Revises: 0005
Create Date: 2026-11-16 00:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Create projects table
    op.create_table(
        'projects',
        sa.Column('id', sa.CHAR(36), primary_key=True),
        sa.Column('enterprise_id', sa.CHAR(36), sa.ForeignKey('enterprises.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('status', sa.String(length=50), server_default='ACTIVE', nullable=False),
        sa.Column('target_deadline', sa.DateTime(timezone=True), nullable=True),
        sa.Column('budget_allocated', sa.Numeric(12, 2), server_default='0.00', nullable=False),
        sa.Column('budget_spent', sa.Numeric(12, 2), server_default='0.00', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('idx_projects_enterprise', 'projects', ['enterprise_id'])
    op.create_index('idx_projects_status', 'projects', ['status'])

    # 2. Add task management columns to tasks table
    op.add_column('tasks', sa.Column('project_id', sa.CHAR(36), sa.ForeignKey('projects.id', ondelete='SET NULL'), nullable=True))
    op.add_column('tasks', sa.Column('review_notes', sa.Text(), nullable=True))
    op.add_column('tasks', sa.Column('requires_approval', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('tasks', sa.Column('approved_by', sa.String(length=255), nullable=True))
    op.add_column('tasks', sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('tasks', sa.Column('history', sa.JSON(), server_default='[]', nullable=False))
    op.create_index('idx_tasks_project', 'tasks', ['project_id'])


def downgrade() -> None:
    op.drop_index('idx_tasks_project', table_name='tasks')
    op.drop_column('tasks', 'history')
    op.drop_column('tasks', 'approved_at')
    op.drop_column('tasks', 'approved_by')
    op.drop_column('tasks', 'requires_approval')
    op.drop_column('tasks', 'review_notes')
    op.drop_column('tasks', 'project_id')
    op.drop_index('idx_projects_status', table_name='projects')
    op.drop_index('idx_projects_enterprise', table_name='projects')
    op.drop_table('projects')
