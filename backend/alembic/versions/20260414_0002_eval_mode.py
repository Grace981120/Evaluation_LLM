"""add eval_runs.eval_mode

Revision ID: 0002
Revises: 0001
Create Date: 2026-04-14

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "eval_runs",
        sa.Column(
            "eval_mode",
            sa.String(length=32),
            nullable=False,
            server_default=sa.text("'judge_llm'"),
        ),
    )
    op.alter_column("eval_runs", "eval_mode", server_default=None)


def downgrade() -> None:
    op.drop_column("eval_runs", "eval_mode")
