import hashlib
import secrets
import time

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.session import Session
from app.repositories.session import SessionRepository


class SessionService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = SessionRepository(db)

    @staticmethod
    def hash_token(token: str) -> str:
        return hashlib.sha256(
            token.encode("utf-8")
        ).hexdigest()

    async def get_by_token(self, token: str) -> Session | None:
        token_hash = self.hash_token(token)
        return await self.repository.get_by_token(token_hash)

    async def get_by_user(self, user_id: str) -> list[Session]:
        return await self.repository.get_by_user(user_id)

    async def create(self, user_id: str) -> tuple[Session, str]:
        raw_token = secrets.token_hex(32)
        token_hash = self.hash_token(raw_token)
        csrf = secrets.token_hex(24)

        expires = (
            int(time.time() * 1000)
            + settings.SESSION_MAX_AGE * 1000
        )

        session = await self.repository.create(
            {
                "token": token_hash,
                "user_id": user_id,
                "csrf": csrf,
                "expires": expires,
            }
        )

        return session, raw_token

    async def delete(self, token: str) -> None:
        session = await self.get_by_token(token)

        if session is not None:
            await self.repository.delete(session)

    async def delete_by_user(self, user_id: str) -> None:
        await self.repository.delete_by_user(user_id)

    async def delete_other_by_user(
        self,
        user_id: str,
        current_token_hash: str,
    ) -> None:
        await self.repository.delete_other_by_user(
            user_id,
            current_token_hash,
        )
