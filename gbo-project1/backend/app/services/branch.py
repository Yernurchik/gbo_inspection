from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.models.record import Record
from app.models.monitoring import Monitoring
from app.models.file import FileModel

from app.repositories import BranchRepository
from app.repositories.audit import AuditRepository
from app.schemas import BranchCreate, BranchUpdate


class BranchService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = BranchRepository(db)
        self.audit_repository = AuditRepository(db)

    async def get_all(self):
        return await self.repository.get_all()

    async def get_by_id(self, branch_id: str):
        return await self.repository.get_by_id(branch_id)

    async def create(self, data: BranchCreate, actor: str):
        try:
            branch_data = data.model_dump()
            branch_data["id"] = str(uuid4())
            branch_data["created_at"] = datetime.now(timezone.utc)

            branch = await self.repository.create(branch_data)

            await self.audit_repository.create({
                "actor": actor,
                "branch_id": branch.id,
                "action": "branch.create",
                "description": f"Создан филиал: {branch.name}",
                "created_at": datetime.now(timezone.utc),
            })

            await self.db.commit()
            return branch

        except Exception:
            await self.db.rollback()
            raise

    async def update(
        self,
        branch_id: str,
        data: BranchUpdate,
        actor: str,
    ):
        try:
            branch = await self.repository.get_by_id(branch_id)

            if branch is None:
                return None

            update_data = data.model_dump(exclude_unset=True)

            updated_branch = await self.repository.update(
                branch,
                update_data,
            )

            await self.audit_repository.create({
                "actor": actor,
                "branch_id": branch_id,
                "action": "branch.update",
                "description": (
                    f"Обновлён филиал: {updated_branch.name}. "
                    f"Изменённые поля: {', '.join(update_data.keys())}"
                ),
                "created_at": datetime.now(timezone.utc),
            })

            await self.db.commit()
            return updated_branch

        except Exception:
            await self.db.rollback()
            raise

    async def delete(self, branch_id: str, actor: str):
        try:
            branch = await self.repository.get_by_id(branch_id)

            if branch is None:
                return False

            checks = [
                (User, "branch_id", "к ней привязаны пользователи"),
                (Record, "branch_id", "в ней зарегистрированы записи"),
                (Monitoring, "branch_id", "в ней есть отчёты мониторинга"),
                (FileModel, "branch_id", "к ней прикреплены файлы"),
            ]

            for model, field, message in checks:
                result = await self.db.execute(
                    select(model.id)
                    .where(getattr(model, field) == branch_id)
                    .limit(1)
                )
                if result.scalar_one_or_none() is not None:
                    raise ValueError(
                        f"Нельзя удалить точку инспекции: {message}. "
                        "Сначала перенесите или удалите связанные данные."
                    )

            await self.audit_repository.create({
                "actor": actor,
                "branch_id": branch_id,
                "action": "branch.delete",
                "description": f"Удалена точка инспекции: {branch.name}",
                "created_at": datetime.now(timezone.utc),
            })

            await self.repository.delete(branch)
            await self.db.commit()
            return True

        except ValueError:
            await self.db.rollback()
            raise
        except Exception:
            await self.db.rollback()
            raise
