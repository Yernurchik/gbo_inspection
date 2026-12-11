"""preserve monitoring author history

Revision ID: 7e4e636d2913
Revises: 52ccaa4a5204
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "7e4e636d2913"
down_revision: Union[str, Sequence[str], None] = "52ccaa4a5204"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "monitoring",
        sa.Column("author_name", sa.String(), nullable=True),
    )

    op.execute(
        """
        UPDATE monitoring
        SET author_name = users.name
        FROM users
        WHERE monitoring.author_id = users.id
        """
    )

    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM monitoring
                WHERE author_name IS NULL
            ) THEN
                RAISE EXCEPTION
                    'Cannot migrate monitoring: author name is missing';
            END IF;
        END
        $$;
        """
    )

    op.alter_column(
        "monitoring",
        "author_name",
        existing_type=sa.String(),
        nullable=False,
    )

    op.drop_constraint(
        "monitoring_author_id_fkey",
        "monitoring",
        type_="foreignkey",
    )

    op.alter_column(
        "monitoring",
        "author_id",
        existing_type=sa.String(),
        nullable=True,
    )

    op.create_foreign_key(
        "monitoring_author_id_fkey",
        "monitoring",
        "users",
        ["author_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM monitoring
                WHERE author_id IS NULL
            ) THEN
                RAISE EXCEPTION
                    'Cannot downgrade: monitoring reports have deleted authors';
            END IF;
        END
        $$;
        """
    )

    op.drop_constraint(
        "monitoring_author_id_fkey",
        "monitoring",
        type_="foreignkey",
    )

    op.alter_column(
        "monitoring",
        "author_id",
        existing_type=sa.String(),
        nullable=False,
    )

    op.create_foreign_key(
        "monitoring_author_id_fkey",
        "monitoring",
        "users",
        ["author_id"],
        ["id"],
    )

    op.drop_column("monitoring", "author_name")
