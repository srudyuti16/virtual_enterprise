"""Add agent memories table and enhance agent messages
 
Revision ID: 0007
Revises: 0006
Create Date: 2026-11-16 01:10:00.000000
 
"""
from alembic import op
import sqlalchemy as sa
 
 
# revision identifiers, used by Alembic.
revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None
 
 
def upgrade() -> None:
    # 1. Create agent_memories table
    op.create_table(
        'agent_memories',
        sa.Column('id', sa.CHAR(36), primary_key=True),
        sa.Column('enterprise_id', sa.CHAR(36), sa.ForeignKey('enterprises.id', ondelete='CASCADE'), nullable=False),
        sa.Column('agent_id', sa.CHAR(36), sa.ForeignKey('agents.id', ondelete='CASCADE'), nullable=True),
        sa.Column('memory_type', sa.String(length=50), server_default='EPISODIC', nullable=False),
        sa.Column('source_task_id', sa.CHAR(36), sa.ForeignKey('tasks.id', ondelete='SET NULL'), nullable=True),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('context_tags', sa.JSON(), server_default='[]', nullable=False),
        sa.Column('importance_score', sa.Float(), server_default='1.0', nullable=False),
        sa.Column('embedding', sa.JSON(), nullable=True),
        sa.Column('access_level', sa.String(length=50), server_default='OPERATIONAL', nullable=False),
        sa.Column('metadata_payload', sa.JSON(), server_default='{}', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('idx_agent_memories_enterprise', 'agent_memories', ['enterprise_id'])
    op.create_index('idx_agent_memories_agent', 'agent_memories', ['agent_id'])
    op.create_index('idx_agent_memories_type', 'agent_memories', ['memory_type'])
    op.create_index('idx_agent_memories_source_task', 'agent_memories', ['source_task_id'])

    # 2. Add communication tracking columns to agent_messages table
    with op.batch_alter_table('agent_messages') as batch_op:
        batch_op.add_column(sa.Column('is_read', sa.Boolean(), server_default=sa.false(), nullable=False))
        batch_op.add_column(sa.Column('read_at', sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column('parent_message_id', sa.CHAR(36), sa.ForeignKey('agent_messages.id', ondelete='SET NULL', name='fk_agent_messages_parent_message_id'), nullable=True))
        batch_op.create_index('idx_agent_messages_read', ['is_read'])
        batch_op.create_index('idx_agent_messages_parent', ['parent_message_id'])


def downgrade() -> None:
    with op.batch_alter_table('agent_messages') as batch_op:
        batch_op.drop_index('idx_agent_messages_parent')
        batch_op.drop_index('idx_agent_messages_read')
        batch_op.drop_column('parent_message_id')
        batch_op.drop_column('read_at')
        batch_op.drop_column('is_read')

    op.drop_index('idx_agent_memories_source_task', table_name='agent_memories')
    op.drop_index('idx_agent_memories_type', table_name='agent_memories')
    op.drop_index('idx_agent_memories_agent', table_name='agent_memories')
    op.drop_index('idx_agent_memories_enterprise', table_name='agent_memories')
    op.drop_table('agent_memories')
