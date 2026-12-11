
from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class FileModel(Base):
    __tablename__ = "files"

    __table_args__ = (
        Index(
            "ix_files_owner",
            "owner_type",
            "owner_id",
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

    owner_type: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    owner_id: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    name: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    category: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    expires: Mapped[str] = mapped_column(
        String,
        nullable=False,
        default="",
        server_default=text("''"),
    )

    mime: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    size: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    storage_name: Mapped[str] = mapped_column(
        String,
        nullable=False,
        unique=True,
    )

    created_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    branch = relationship(
        "Branch",
        back_populates="files",
    )
