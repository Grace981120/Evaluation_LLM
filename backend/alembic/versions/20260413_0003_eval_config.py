"""eval run config and job extra_payload

Revision ID: 0003
Revises: 0002
Create Date: 2026-04-13

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("eval_runs", sa.Column("config", sa.JSON(), nullable=True))
    op.add_column("eval_job_items", sa.Column("extra_payload", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("eval_job_items", "extra_payload")
    op.drop_column("eval_runs", "config")
