
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User


class UserRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    # Получить всех пользователей
    async def get_all(self) -> list[User]:
        result = await self.db.execute(
            select(User).order_by(User.created_at.desc())
        )

        return list(result.scalars().all())

    # Получить пользователя по ID
    async def get_by_id(self, user_id: str) -> User | None:
        result = await self.db.execute(
            select(User).where(User.id == user_id)
        )

        return result.scalar_one_or_none()

    # Найти пользователя по email
    async def get_by_email(self, email: str) -> User | None:
        result = await self.db.execute(
            select(User).where(
                func.lower(User.email) == email.lower()
            )
        )

        return result.scalar_one_or_none()

    # Найти пользователя по username
    async def get_by_username(self, username: str) -> User | None:
        result = await self.db.execute(
            select(User).where(
                func.lower(User.username) == username.lower()
            )
        )

        return result.scalar_one_or_none()

    # Получить пользователей филиала
    async def get_by_branch(self, branch_id: str) -> list[User]:
        result = await self.db.execute(
            select(User)
            .where(User.branch_id == branch_id)
            .order_by(User.created_at.desc())
        )

        return list(result.scalars().all())

    # Создать пользователя
    async def create(self, data: dict) -> User:
        user = User(**data)

        self.db.add(user)

        await self.db.flush()
        await self.db.refresh(user)

        return user

    # Обновить пользователя
    async def update(
        self,
        user: User,
        data: dict,
    ) -> User:
        for key, value in data.items():
            setattr(user, key, value)

        await self.db.flush()
        await self.db.refresh(user)

        return user

    # Удалить пользователя
    async def delete(self, user: User) -> None:
        await self.db.delete(user)
        await self.db.flush()
