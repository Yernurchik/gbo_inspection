
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class User(Base):
    __tablename__ = "users"

    __table_args__ = (
        CheckConstraint(
            "role IN ('admin', 'member')",
            name="check_users_role",
        ),
    )

    id: Mapped[str] = mapped_column(
        String,
        primary_key=True,
    )

    email: Mapped[str] = mapped_column(
        String,
        nullable=False,
        unique=True,
    )

    username: Mapped[str | None] = mapped_column(
        String,
        nullable=True,
    )

    name: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    password: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    role: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    branch_id: Mapped[str | None] = mapped_column(
        String,
        ForeignKey("branches.id"),
        nullable=True,
    )

    active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default=text("true"),
    )

    created_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    branch = relationship(
        "Branch",
        back_populates="users",
    )

    sessions = relationship(
        "Session",
        back_populates="user",
    )

    monitoring_reports = relationship(
        "Monitoring",
        back_populates="author",
    )


Index(
    "users_username",
    func.lower(User.username),
    unique=True,
    postgresql_where=User.username.is_not(None),
)
