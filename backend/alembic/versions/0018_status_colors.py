"""Persist a configurable color for every booking status."""

import sqlalchemy as sa
from sqlalchemy.dialects import mysql

from alembic import op

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "statuses",
        sa.Column("color", mysql.CHAR(7), nullable=False, server_default="#64748B"),
    )
    op.execute(
        sa.text(
            "UPDATE statuses SET color = CASE code "
            "WHEN 'DONE' THEN '#168761' "
            "WHEN 'REJECTION' THEN '#C13D58' "
            "WHEN 'PARKING' THEN '#A16207' "
            "WHEN 'BUNDLE' THEN '#315CF5' "
            "WHEN 'HRS_PREVIEW' THEN '#7C3AED' "
            "ELSE '#64748B' END"
        )
    )


def downgrade():
    op.drop_column("statuses", "color")
