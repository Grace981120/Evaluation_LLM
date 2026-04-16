"""dimension_groups and dimensions.group_id

Revision ID: 0004
Revises: 0003
Create Date: 2026-04-13

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "dimension_groups",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(length=256), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.PrimaryKeyConstraint("id"),
    )
    op.execute(
        sa.text(
            "INSERT INTO dimension_groups (name, sort_order, created_at) VALUES ('AI教评', 0, CURRENT_TIMESTAMP)"
        )
    )
    conn = op.get_bind()
    gid_row = conn.execute(sa.text("SELECT id FROM dimension_groups ORDER BY id LIMIT 1")).fetchone()
    gid = int(gid_row[0]) if gid_row else 1

    with op.batch_alter_table("dimensions") as batch_op:
        batch_op.add_column(sa.Column("group_id", sa.Integer(), nullable=True))
    op.execute(sa.text(f"UPDATE dimensions SET group_id = {gid} WHERE group_id IS NULL"))
    with op.batch_alter_table("dimensions") as batch_op:
        batch_op.alter_column("group_id", nullable=False)
        batch_op.create_foreign_key(
            "fk_dimensions_dimension_groups",
            "dimension_groups",
            ["group_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("dimensions") as batch_op:
        batch_op.drop_constraint("fk_dimensions_dimension_groups", type_="foreignkey")
        batch_op.drop_column("group_id")
    op.drop_table("dimension_groups")
