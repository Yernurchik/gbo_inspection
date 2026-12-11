
from sqlalchemy import (
    CheckConstraint,
    DateTime,
    String,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Branch(Base):
    __tablename__ = "branches"

    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'active', 'rejected')",
            name="check_branch_status",
        ),
    )

    id: Mapped[str] = mapped_column(
        String,
        primary_key=True,
    )

    name: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    city: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    address: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    manager: Mapped[str] = mapped_column(
        String,
        nullable=False,
        default="",
        server_default=text("''"),
    )

    phone: Mapped[str] = mapped_column(
        String,
        nullable=False,
        default="",
        server_default=text("''"),
    )

    status: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    created_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    users = relationship(
        "User",
        back_populates="branch",
    )

    records = relationship(
        "Record",
        back_populates="branch",
    )

    files = relationship(
        "FileModel",
        back_populates="branch",
    )
