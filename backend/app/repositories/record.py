
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.record import Record


class RecordRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    # Получить все записи
    async def get_all(self) -> list[Record]:
        result = await self.db.execute(
            select(Record).order_by(Record.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить запись по ID
    async def get_by_id(self, record_id: str) -> Record | None:
        result = await self.db.execute(
            select(Record).where(Record.id == record_id)
        )
        return result.scalar_one_or_none()

    # Получить записи филиала
    async def get_by_branch(self, branch_id: str) -> list[Record]:
        result = await self.db.execute(
            select(Record)
            .where(Record.branch_id == branch_id)
            .order_by(Record.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить записи по типу
    async def get_by_type(self, record_type: str) -> list[Record]:
        result = await self.db.execute(
            select(Record)
            .where(Record.type == record_type)
            .order_by(Record.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить записи филиала по типу
    async def get_by_branch_and_type(
        self,
        branch_id: str,
        record_type: str,
    ) -> list[Record]:
        result = await self.db.execute(
            select(Record)
            .where(
                Record.branch_id == branch_id,
                Record.type == record_type,
            )
            .order_by(Record.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить неархивные записи филиала
    async def get_active_by_branch(
        self,
        branch_id: str,
    ) -> list[Record]:
        result = await self.db.execute(
            select(Record)
            .where(
                Record.branch_id == branch_id,
                Record.archived.is_(False),
            )
            .order_by(Record.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить архивные записи филиала
    async def get_archived_by_branch(
        self,
        branch_id: str,
    ) -> list[Record]:
        result = await self.db.execute(
            select(Record)
            .where(
                Record.branch_id == branch_id,
                Record.archived.is_(True),
            )
            .order_by(Record.created_at.desc())
        )
        return list(result.scalars().all())

    # Создать запись
    async def create(self, data: dict) -> Record:
        record = Record(**data)

        self.db.add(record)
        await self.db.flush()
        await self.db.refresh(record)

        return record

    # Обновить запись
    async def update(
        self,
        record: Record,
        data: dict,
    ) -> Record:
        for key, value in data.items():
            setattr(record, key, value)

        await self.db.flush()
        await self.db.refresh(record)

        return record

    # Архивировать запись
    async def archive(self, record: Record) -> Record:
        record.archived = True

        await self.db.flush()
        await self.db.refresh(record)

        return record

    # Восстановить запись из архива
    async def restore(self, record: Record) -> Record:
        record.archived = False

        await self.db.flush()
        await self.db.refresh(record)

        return record

    # Удалить запись
    async def delete(self, record: Record) -> None:
        await self.db.delete(record)
        await self.db.flush()
