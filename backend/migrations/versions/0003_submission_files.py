"""Record where each upload was stored and how big it was.

  - submissions.stored_filename: the file's name inside backend/uploads. Needed to remove a
    user's files when an admin deletes them.
  - submissions.size_bytes: shown in the admin document list.

Both are NULL for uploads made before this migration (and for submissions that never stored
a file, such as GitHub lookups and rejected uploads).

Revision ID: 0003_submission_files
Revises: 0002_production_schema
Create Date: 2026-11-14
"""
from alembic import op
import sqlalchemy as sa


revision = '0003_submission_files'
down_revision = '0002_production_schema'
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table('submissions', schema=None) as batch_op:
        batch_op.add_column(sa.Column('stored_filename', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('size_bytes', sa.Integer(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('submissions', schema=None) as batch_op:
        batch_op.drop_column('size_bytes')
        batch_op.drop_column('stored_filename')
