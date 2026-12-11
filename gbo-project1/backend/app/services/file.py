from datetime import datetime, timezone
from uuid import uuid4

from fastapi import UploadFile
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.storage import (
    MAX_FILES,
    MAX_TOTAL_SIZE,
    delete_content,
    save_content,
    validate_content,
)
from app.models.audit import Audit
from app.models.branch import Branch
from app.models.file import FileModel
from app.models.record import Record
from app.models.user import User
from app.repositories.file import FileRepository


class FileService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = FileRepository(db)

    async def get_all(self):
        return await self.repository.get_all()

    async def get_by_id(self, file_id: str):
        return await self.repository.get_by_id(file_id)

    async def get_by_branch(self, branch_id: str):
        return await self.repository.get_by_branch(branch_id)

    async def get_by_owner(self, owner_type: str, owner_id: str):
        return await self.repository.get_by_owner(
            owner_type,
            owner_id,
        )

    async def get_by_category(self, category: str):
        return await self.repository.get_by_category(category)

    async def upload(
        self,
        user: User,
        owner_type: str,
        owner_id: str,
        category: str,
        expires: str,
        uploads: list[UploadFile],
    ) -> dict:
        saved_paths = []

        try:
            if owner_type not in {"record", "branch"}:
                raise ValueError("Неверный владелец документа")

            if not owner_id or len(owner_id) > 255:
                raise ValueError("Укажите владельца документа")

            if not category or len(category) > 80:
                raise ValueError("Укажите категорию документа")

            if not 1 <= len(uploads) <= MAX_FILES:
                raise ValueError("Выберите от 1 до 10 файлов")

            if owner_type == "record":
                result = await self.db.execute(
                    select(Record).where(
                        Record.id == owner_id
                    )
                )
                owner = result.scalar_one_or_none()

                if owner is None:
                    raise ValueError("Запись реестра не найдена")

                branch_id = owner.branch_id

            else:
                result = await self.db.execute(
                    select(Branch).where(
                        Branch.id == owner_id
                    )
                )
                owner = result.scalar_one_or_none()

                if owner is None:
                    raise ValueError("Филиал не найден")

                branch_id = owner.id

            if user.role != "admin" and user.branch_id != branch_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Нет доступа к этому филиалу",
                )

            if expires:
                try:
                    datetime.strptime(expires, "%Y-%m-%d")
                except ValueError:
                    raise ValueError(
                        "Некорректная дата окончания документа"
                    )

            validated = []
            total_size = 0

            for upload in uploads:
                content = await upload.read(
                    10 * 1024 * 1024 + 1
                )

                file_data = validate_content(
                    upload.filename or "file",
                    content,
                )

                if category == "contract" and file_data["mime"] not in {
                    "application/pdf",
                    "application/msword",
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                }:
                    raise ValueError(
                        "Договор загрузите в формате PDF или Word"
                    )

                if category == "passport" and file_data["mime"] != "application/pdf":
                    raise ValueError(
                        "Паспорт оборудования загрузите в формате PDF"
                    )

                total_size += file_data["size"]

                if total_size > MAX_TOTAL_SIZE:
                    raise ValueError(
                        "Общий размер файлов не должен превышать 30 МБ"
                    )

                validated.append(file_data)

            now = datetime.now(timezone.utc)

            for file_data in validated:
                storage_name, path = save_content(
                    file_data["content"]
                )
                saved_paths.append(path)

                self.db.add(
                    FileModel(
                        id=str(uuid4()),
                        branch_id=branch_id,
                        owner_type=owner_type,
                        owner_id=owner_id,
                        name=file_data["name"],
                        category=category,
                        expires=expires,
                        mime=file_data["mime"],
                        size=file_data["size"],
                        storage_name=storage_name,
                        created_at=now,
                    )
                )

            self.db.add(
                Audit(
                    actor=user.name,
                    branch_id=branch_id,
                    action="upload",
                    description=f"Загружено файлов: {len(validated)}",
                    created_at=now,
                )
            )

            await self.db.commit()

            return {"count": len(validated)}

        except Exception:
            await self.db.rollback()

            for path in saved_paths:
                path.unlink(missing_ok=True)

            raise
