
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.file import FileModel


class FileRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    # Получить все файлы
    async def get_all(self) -> list[FileModel]:
        result = await self.db.execute(
            select(FileModel).order_by(
                FileModel.created_at.desc()
            )
        )
        return list(result.scalars().all())

    # Найти файл по ID
    async def get_by_id(self, file_id: str) -> FileModel | None:
        result = await self.db.execute(
            select(FileModel).where(FileModel.id == file_id)
        )
        return result.scalar_one_or_none()

    # Получить файлы филиала
    async def get_by_branch(
        self,
        branch_id: str,
    ) -> list[FileModel]:
        result = await self.db.execute(
            select(FileModel)
            .where(FileModel.branch_id == branch_id)
            .order_by(FileModel.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить файлы владельца
    async def get_by_owner(
        self,
        owner_type: str,
        owner_id: str,
    ) -> list[FileModel]:
        result = await self.db.execute(
            select(FileModel)
            .where(
                FileModel.owner_type == owner_type,
                FileModel.owner_id == owner_id,
            )
            .order_by(FileModel.created_at.desc())
        )
        return list(result.scalars().all())

    # Получить файлы по категории
    async def get_by_category(
        self,
        category: str,
    ) -> list[FileModel]:
        result = await self.db.execute(
            select(FileModel)
            .where(FileModel.category == category)
            .order_by(FileModel.created_at.desc())
        )
        return list(result.scalars().all())

    # Создать запись о файле
    async def create(self, data: dict) -> FileModel:
        file = FileModel(**data)

        self.db.add(file)
        await self.db.flush()
        await self.db.refresh(file)

        return file

    # Обновить запись о файле
    async def update(
        self,
        file: FileModel,
        data: dict,
    ) -> FileModel:
        for key, value in data.items():
            setattr(file, key, value)

        await self.db.flush()
        await self.db.refresh(file)

        return file

    # Удалить запись о файле
    async def delete(self, file: FileModel) -> None:
        await self.db.delete(file)
        await self.db.flush()
