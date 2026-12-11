
from sqlalchemy import (
    DateTime,
    ForeignKey,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Monitoring(Base):
    __tablename__ = "monitoring"

    __table_args__ = (
        UniqueConstraint(
            "equipment_id",
            "period",
            name="uq_monitoring_equipment_period",
        ),
    )

    id: Mapped[str] = mapped_column(
        String,
        primary_key=True,
    )

    branch_id: Mapped[str] = mapped_column(
        String,
        ForeignKey("branches.id"),
        nullable=False,
    )

    equipment_id: Mapped[str] = mapped_column(
        String,
        ForeignKey("records.id"),
        nullable=False,
    )

    room_id: Mapped[str] = mapped_column(
        String,
        ForeignKey("records.id"),
        nullable=False,
    )

    period: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    location: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    condition: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    notes: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default="",
        server_default=text("''"),
    )

    author_id: Mapped[str | None] = mapped_column(
        String,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    author_name: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    created_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    equipment = relationship(
        "Record",
        foreign_keys=[equipment_id],
        back_populates="equipment_reports",
    )

    room = relationship(
        "Record",
        foreign_keys=[room_id],
        back_populates="room_reports",
    )

    author = relationship(
        "User",
        back_populates="monitoring_reports",
    )
