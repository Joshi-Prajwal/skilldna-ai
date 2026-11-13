"""Baseline: the schema as it was when Alembic was introduced.

This is exactly what ``Base.metadata.create_all()`` plus the old hand-written
``ensure_columns()`` produced, generated with ``alembic revision --autogenerate`` against an
empty database. Nothing here is new.

Every statement is ``IF NOT EXISTS``. A database that already has all of these tables is
stamped at this revision instead of running it (see app/db_bootstrap.py); one from an older
version of the app that is missing some of them runs it and gets only the missing ones.

Revision ID: 0001_baseline
Revises:
Create Date: 2026-11-13
"""
from alembic import op
import sqlalchemy as sa


revision = '0001_baseline'
down_revision = None
branch_labels = None
depends_on = None

# Used by app/db_bootstrap.py to recognise a pre-Alembic database.
BASELINE_TABLES = (
    'users',
    'answer_fingerprints',
    'daily_attempts',
    'interview_sessions',
    'mock_sessions',
    'phase_attempts',
    'plan_baselines',
    'plan_snapshots',
    'plan_tasks',
    'reminder_settings',
    'skill_scores',
    'submissions',
    'extracted_skills',
)


def upgrade() -> None:
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('email', sa.String(), nullable=False),
        sa.Column('email_canonical', sa.String(), nullable=True),
        sa.Column('target_role', sa.String(), nullable=True),
        sa.Column('assistant_context', sa.Boolean(), nullable=False),
        sa.Column('hashed_password', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index('ix_users_email', 'users', ['email'], unique=True, if_not_exists=True)
    op.create_index('ix_users_email_canonical', 'users', ['email_canonical'], unique=False, if_not_exists=True)
    op.create_index('ix_users_id', 'users', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'answer_fingerprints',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('fingerprint', sa.String(), nullable=False),
        sa.Column('source', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index('ix_answer_fingerprints_fingerprint', 'answer_fingerprints', ['fingerprint'], unique=False, if_not_exists=True)
    op.create_index('ix_answer_fingerprints_id', 'answer_fingerprints', ['id'], unique=False, if_not_exists=True)
    op.create_index('ix_answer_fingerprints_user_id', 'answer_fingerprints', ['user_id'], unique=False, if_not_exists=True)

    op.create_table(
        'daily_attempts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('day', sa.String(), nullable=False),
        sa.Column('challenge_id', sa.String(), nullable=False),
        sa.Column('skill', sa.String(), nullable=False),
        sa.Column('answer_index', sa.Integer(), nullable=False),
        sa.Column('correct', sa.Boolean(), nullable=False),
        sa.Column('points', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'day', name='uq_daily_user_day'),
        if_not_exists=True,
    )
    op.create_index('ix_daily_attempts_id', 'daily_attempts', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'interview_sessions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('role', sa.String(), nullable=False),
        sa.Column('status', sa.String(), nullable=False),
        sa.Column('state', sa.JSON(), nullable=True),
        sa.Column('overall', sa.Float(), nullable=True),
        sa.Column('started_at', sa.DateTime(), nullable=True),
        sa.Column('finished_at', sa.DateTime(), nullable=True),
        sa.Column('integrity_points', sa.Float(), nullable=False),
        sa.Column('integrity_flags', sa.JSON(), nullable=True),
        sa.Column('end_reason', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index('ix_interview_sessions_id', 'interview_sessions', ['id'], unique=False, if_not_exists=True)
    op.create_index('ix_interview_sessions_user_id', 'interview_sessions', ['user_id'], unique=False, if_not_exists=True)

    op.create_table(
        'mock_sessions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('kind', sa.String(), nullable=False),
        sa.Column('role', sa.String(), nullable=False),
        sa.Column('status', sa.String(), nullable=True),
        sa.Column('questions', sa.JSON(), nullable=True),
        sa.Column('answers', sa.JSON(), nullable=True),
        sa.Column('violations', sa.JSON(), nullable=True),
        sa.Column('time_limit_seconds', sa.Integer(), nullable=False),
        sa.Column('started_at', sa.DateTime(), nullable=False),
        sa.Column('deadline_at', sa.DateTime(), nullable=False),
        sa.Column('ended_at', sa.DateTime(), nullable=True),
        sa.Column('result', sa.JSON(), nullable=True),
        sa.Column('integrity_points', sa.Float(), nullable=False),
        sa.Column('integrity_flags', sa.JSON(), nullable=True),
        sa.Column('end_reason', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index('ix_mock_sessions_id', 'mock_sessions', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'phase_attempts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('role', sa.String(), nullable=False),
        sa.Column('phase_index', sa.Integer(), nullable=False),
        sa.Column('score', sa.Float(), nullable=False),
        sa.Column('passed', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index('ix_phase_attempts_id', 'phase_attempts', ['id'], unique=False, if_not_exists=True)
    op.create_index('ix_phase_attempts_user_id', 'phase_attempts', ['user_id'], unique=False, if_not_exists=True)

    op.create_table(
        'plan_baselines',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('skill_key', sa.String(), nullable=False),
        sa.Column('baseline_score', sa.Float(), nullable=False),
        sa.Column('captured_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'skill_key', name='uq_baseline_user_skill'),
        if_not_exists=True,
    )
    op.create_index('ix_plan_baselines_id', 'plan_baselines', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'plan_snapshots',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('role', sa.String(), nullable=False),
        sa.Column('day', sa.String(), nullable=False),
        sa.Column('overall_score', sa.Float(), nullable=False),
        sa.Column('progress_percent', sa.Float(), nullable=False),
        sa.Column('gap_count', sa.Integer(), nullable=False),
        sa.Column('tasks_done', sa.Integer(), nullable=False),
        sa.Column('tasks_total', sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'role', 'day', name='uq_plan_snapshot_user_role_day'),
        if_not_exists=True,
    )
    op.create_index('ix_plan_snapshots_id', 'plan_snapshots', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'plan_tasks',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('task_key', sa.String(), nullable=False),
        sa.Column('done', sa.Boolean(), nullable=False),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'task_key', name='uq_plan_task_user_key'),
        if_not_exists=True,
    )
    op.create_index('ix_plan_tasks_id', 'plan_tasks', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'reminder_settings',
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('email_opt_in', sa.Boolean(), nullable=False),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('user_id'),
        if_not_exists=True,
    )
    op.create_table(
        'skill_scores',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('skill_name', sa.String(), nullable=False),
        sa.Column('category', sa.String(), nullable=True),
        sa.Column('score', sa.Float(), nullable=False),
        sa.Column('sources', sa.JSON(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index('ix_skill_scores_id', 'skill_scores', ['id'], unique=False, if_not_exists=True)
    op.create_index('ix_skill_scores_skill_name', 'skill_scores', ['skill_name'], unique=False, if_not_exists=True)

    op.create_table(
        'submissions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('source_type', sa.String(), nullable=False),
        sa.Column('original_filename', sa.String(), nullable=True),
        sa.Column('raw_text', sa.Text(), nullable=True),
        sa.Column('status', sa.String(), nullable=True),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.Column('detected_name', sa.String(), nullable=True),
        sa.Column('content_hash', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index('ix_submissions_content_hash', 'submissions', ['content_hash'], unique=False, if_not_exists=True)
    op.create_index('ix_submissions_id', 'submissions', ['id'], unique=False, if_not_exists=True)

    op.create_table(
        'extracted_skills',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('submission_id', sa.Integer(), nullable=False),
        sa.Column('skill_name', sa.String(), nullable=False),
        sa.Column('category', sa.String(), nullable=True),
        sa.Column('confidence', sa.Float(), nullable=True),
        sa.Column('evidence', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['submission_id'], ['submissions.id']),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_index('ix_extracted_skills_id', 'extracted_skills', ['id'], unique=False, if_not_exists=True)
    op.create_index('ix_extracted_skills_skill_name', 'extracted_skills', ['skill_name'], unique=False, if_not_exists=True)


def downgrade() -> None:
    op.drop_table('extracted_skills')
    op.drop_table('submissions')
    op.drop_table('skill_scores')
    op.drop_table('reminder_settings')
    op.drop_table('plan_tasks')
    op.drop_table('plan_snapshots')
    op.drop_table('plan_baselines')
    op.drop_table('phase_attempts')
    op.drop_table('mock_sessions')
    op.drop_table('interview_sessions')
    op.drop_table('daily_attempts')
    op.drop_table('answer_fingerprints')
    op.drop_table('users')
