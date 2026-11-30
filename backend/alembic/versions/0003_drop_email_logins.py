"""drop email sign-in links (Supabase Auth handles sign-in now)

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-29 20:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table('email_logins', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_email_logins_email'))
    op.drop_table('email_logins')


def downgrade() -> None:
    op.create_table('email_logins',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('email', sa.String(length=255), nullable=False),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('token_hash')
    )
    with op.batch_alter_table('email_logins', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_email_logins_email'), ['email'], unique=False)
