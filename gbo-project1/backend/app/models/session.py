
from sqlalchemy import BigInteger, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Session(Base):
    __tablename__ = "sessions"

    token: Mapped[str] = mapped_column(
        String,
        primary_key=True,
    )

    user_id: Mapped[str] = mapped_column(
        String,
        ForeignKey("users.id"),
        nullable=False,
    )

    csrf: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    # Unix timestamp в миллисекундах
    expires: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    user: Mapped["User"] = relationship(
        back_populates="sessions",
    )

