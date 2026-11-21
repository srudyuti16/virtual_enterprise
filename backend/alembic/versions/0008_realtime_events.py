"""Add enterprise_events table for persistent real-time infrastructure

Revision ID: 0008
Revises: 0007
Create Date: 2026-11-16 11:55:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'enterprise_events',
        sa.Column('id', sa.CHAR(36), primary_key=True),
        sa.Column('enterprise_id', sa.CHAR(36), sa.ForeignKey('enterprises.id', ondelete='CASCADE'), nullable=False),
        sa.Column('sequence_number', sa.BigInteger(), nullable=False),
        sa.Column('event_type', sa.String(length=100), nullable=False),
        sa.Column('entity_type', sa.String(length=50), nullable=False),
        sa.Column('entity_id', sa.CHAR(36), nullable=True),
        sa.Column('actor_type', sa.String(length=50), nullable=False),
        sa.Column('actor_id', sa.CHAR(36), nullable=True),
        sa.Column('payload', sa.JSON(), server_default='{}', nullable=False),
        sa.Column('correlation_id', sa.String(length=128), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('idx_enterprise_events_enterprise', 'enterprise_events', ['enterprise_id'])
    op.create_index('idx_enterprise_events_seq', 'enterprise_events', ['sequence_number'])
    op.create_index('idx_enterprise_events_type', 'enterprise_events', ['event_type'])
    op.create_index('idx_enterprise_events_entity', 'enterprise_events', ['entity_type', 'entity_id'])
    op.create_index('idx_enterprise_events_correlation', 'enterprise_events', ['correlation_id'])
    op.create_index('idx_enterprise_events_created', 'enterprise_events', ['created_at'])
    op.create_unique_constraint('uq_enterprise_event_seq', 'enterprise_events', ['enterprise_id', 'sequence_number'])


def downgrade() -> None:
    op.drop_table('enterprise_events')
