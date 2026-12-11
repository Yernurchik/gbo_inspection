
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import Audit


class AuditRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    # Получить все события
    async def get_all(self) -> list[Audit]:
        result = await self.db.execute(
            select(Audit).order_by(Audit.created_at.desc())
        )
        return list(result.scalars().all())

    # Найти событие по ID
    async def get_by_id(self, audit_id: int) -> Audit | None:
        result = await self.db.execute(
            select(Audit).where(Audit.id == audit_id)
        )
        return result.scalar_one_or_none()

    # Получить события пользователя
    async def get_by_actor(self, actor: str) -> list[Audit]:
        result = await self.db.execute(
            select(Audit)
            .where(Audit.actor == actor)
            .order_by(Audit.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить события филиала
    async def get_by_branch(self, branch_id: str) -> list[Audit]:
        result = await self.db.execute(
            select(Audit)
            .where(Audit.branch_id == branch_id)
            .order_by(Audit.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить события по типу действия
    async def get_by_action(self, action: str) -> list[Audit]:
        result = await self.db.execute(
            select(Audit)
            .where(Audit.action == action)
            .order_by(Audit.created_at.desc())
        )
        return list(result.scalars().all())

    # Создать событие аудита
    async def create(self, data: dict) -> Audit:
        audit = Audit(**data)

        self.db.add(audit)
        await self.db.flush()
        await self.db.refresh(audit)

        return audit
