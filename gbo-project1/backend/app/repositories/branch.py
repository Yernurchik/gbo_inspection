
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.branch import Branch


class BranchRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    # Получить все филиалы
    async def get_all(self) -> list[Branch]:
        result = await self.db.execute(
            select(Branch).order_by(Branch.created_at.desc())
        )

        return list(result.scalars().all())

    # Получить филиал по ID
    async def get_by_id(self, branch_id: str) -> Branch | None:
        result = await self.db.execute(
            select(Branch).where(Branch.id == branch_id)
        )

        return result.scalar_one_or_none()

    # Создать филиал
    async def create(self, data: dict) -> Branch:
        branch = Branch(**data)

        self.db.add(branch)

        await self.db.flush()
        await self.db.refresh(branch)

        return branch

    # Обновить филиал
    async def update(
        self,
        branch: Branch,
        data: dict,
    ) -> Branch:

        for key, value in data.items():
            setattr(branch, key, value)

        await self.db.flush()
        await self.db.refresh(branch)

        return branch

    # Удалить филиал
    async def delete(self, branch: Branch) -> None:
        await self.db.delete(branch)
        await self.db.flush()

