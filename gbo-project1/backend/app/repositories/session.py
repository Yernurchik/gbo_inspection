
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.session import Session
from app.models.user import User


class SessionRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_token(self, token: str) -> Session | None:
        result = await self.db.execute(
            select(Session)
            .options(
                selectinload(Session.user).selectinload(User.branch)
            )
            .where(Session.token == token)
        )

        return result.scalar_one_or_none()

    async def get_by_user(self, user_id: str) -> list[Session]:
        result = await self.db.execute(
            select(Session).where(Session.user_id == user_id)
        )

        return list(result.scalars().all())

    async def create(self, data: dict) -> Session:
        session = Session(**data)

        self.db.add(session)

        await self.db.flush()
        await self.db.refresh(session)

        return session

    async def delete(self, session: Session) -> None:
        await self.db.delete(session)
        await self.db.flush()

    async def delete_by_user(self, user_id: str) -> None:
        await self.db.execute(
            delete(Session).where(Session.user_id == user_id)
        )

        await self.db.flush()

    async def delete_other_by_user(
        self,
        user_id: str,
        current_token_hash: str,
    ) -> None:
        await self.db.execute(
            delete(Session).where(
                Session.user_id == user_id,
                Session.token != current_token_hash,
            )
        )

        await self.db.flush()
