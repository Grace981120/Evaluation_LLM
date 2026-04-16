"""eval_predictions.prompt_version_id 快照

Revision ID: 0005
Revises: 0004
Create Date: 2026-04-14
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("eval_predictions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("prompt_version_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_eval_predictions_prompt_version_id",
            "prompt_versions",
            ["prompt_version_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("eval_predictions", schema=None) as batch_op:
        batch_op.drop_constraint("fk_eval_predictions_prompt_version_id", type_="foreignkey")
        batch_op.drop_column("prompt_version_id")
