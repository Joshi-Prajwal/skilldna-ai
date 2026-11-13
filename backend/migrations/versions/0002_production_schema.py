"""Production schema: activity log, user role and active flag, indexes, UTC timestamps.

  - activity_logs: audit trail (who, what, when, from where)
  - users.role ('user' | 'admin', checked by the database) and users.is_active
  - indexes on the columns the routers filter on. PostgreSQL does not index foreign keys
    by itself, so these matter there.
  - PostgreSQL only: every timestamp column becomes TIMESTAMP WITH TIME ZONE. Existing values
    were written as UTC, so they are converted as UTC. SQLite has no timezone type and needs
    no change.

Started from ``alembic revision --autogenerate``; the check constraint and the timestamp
conversion were added by hand (autogenerate detects neither).

Revision ID: 0002_production_schema
Revises: 0001_baseline
Create Date: 2026-11-13
"""
from alembic import op
import sqlalchemy as sa


revision = '0002_production_schema'
down_revision = '0001_baseline'
branch_labels = None
depends_on = None

NEW_INDEXES = (
    ('ix_submissions_user_id', 'submissions', ['user_id']),
    ('ix_submissions_status', 'submissions', ['status']),
    ('ix_extracted_skills_submission_id', 'extracted_skills', ['submission_id']),
    ('ix_skill_scores_user_id', 'skill_scores', ['user_id']),
    ('ix_mock_sessions_user_id', 'mock_sessions', ['user_id']),
    ('ix_daily_attempts_day', 'daily_attempts', ['day']),
)

TIMESTAMP_COLUMNS = (
    ('users', 'created_at'),
    ('submissions', 'created_at'),
    ('skill_scores', 'updated_at'),
    ('mock_sessions', 'started_at'),
    ('mock_sessions', 'deadline_at'),
    ('mock_sessions', 'ended_at'),
    ('plan_tasks', 'updated_at'),
    ('daily_attempts', 'created_at'),
    ('plan_baselines', 'captured_at'),
    ('reminder_settings', 'updated_at'),
    ('phase_attempts', 'created_at'),
    ('interview_sessions', 'started_at'),
    ('interview_sessions', 'finished_at'),
    ('answer_fingerprints', 'created_at'),
)


def _is_postgres() -> bool:
    return op.get_context().dialect.name == 'postgresql'


def upgrade() -> None:
    op.create_table(
        'activity_logs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=True),
        sa.Column('action', sa.String(length=64), nullable=False),
        sa.Column('details', sa.JSON(), nullable=True),
        sa.Column('ip', sa.String(length=64), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_activity_logs_user_id', 'activity_logs', ['user_id'], unique=False)
    op.create_index('ix_activity_logs_action', 'activity_logs', ['action'], unique=False)
    op.create_index('ix_activity_logs_created_at', 'activity_logs', ['created_at'], unique=False)

    for name, table, columns in NEW_INDEXES:
        op.create_index(name, table, columns, unique=False)

    # Existing rows get role 'user' and is_active true from the server defaults.
    # batch_alter_table: SQLite rebuilds the table (it cannot add a constraint in place);
    # PostgreSQL runs ordinary ALTER TABLE statements.
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('role', sa.String(length=20), server_default='user', nullable=False))
        batch_op.add_column(sa.Column('is_active', sa.Boolean(), server_default=sa.true(), nullable=False))
        batch_op.create_check_constraint('ck_users_role', "role IN ('user', 'admin')")

    if _is_postgres():
        for table, column in TIMESTAMP_COLUMNS:
            op.alter_column(
                table, column,
                type_=sa.DateTime(timezone=True),
                existing_type=sa.DateTime(),
                postgresql_using=f"{column} AT TIME ZONE 'UTC'",
            )


def downgrade() -> None:
    if _is_postgres():
        for table, column in TIMESTAMP_COLUMNS:
            op.alter_column(
                table, column,
                type_=sa.DateTime(),
                existing_type=sa.DateTime(timezone=True),
                postgresql_using=f"{column} AT TIME ZONE 'UTC'",
            )

    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_constraint('ck_users_role', type_='check')
        batch_op.drop_column('is_active')
        batch_op.drop_column('role')

    for name, table, _ in reversed(NEW_INDEXES):
        op.drop_index(name, table_name=table)

    op.drop_index('ix_activity_logs_created_at', table_name='activity_logs')
    op.drop_index('ix_activity_logs_action', table_name='activity_logs')
    op.drop_index('ix_activity_logs_user_id', table_name='activity_logs')
    op.drop_table('activity_logs')
