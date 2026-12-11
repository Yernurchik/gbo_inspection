from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Record(Base):
    __tablename__ = "records"

    __table_args__ = (
        CheckConstraint(
            "type IN ('equipment', 'personnel', 'room')",
            name="check_record_type",
        ),
        Index(
            "ix_records_branch_type",
            "branch_id",
            "type",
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

    type: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    name: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    data: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    archived: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )

    created_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    updated_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    branch = relationship(
        "Branch",
        back_populates="records",
    )

    equipment_reports = relationship(
        "Monitoring",
        foreign_keys="Monitoring.equipment_id",
        back_populates="equipment",
    )

    room_reports = relationship(
        "Monitoring",
        foreign_keys="Monitoring.room_id",
        back_populates="room",
    )
