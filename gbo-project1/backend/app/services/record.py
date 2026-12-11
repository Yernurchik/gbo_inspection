import json
import math
from datetime import date, datetime, timezone
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.branch import Branch
from app.models.record import Record
from app.models.monitoring import Monitoring
from app.models.file import FileModel
from app.repositories.record import RecordRepository
from app.repositories.audit import AuditRepository
from app.schemas.record import RecordCreate, RecordUpdate


RECORD_FIELDS = {
    "equipment": [
        "kind", "model", "inventory", "serial", "manufacturer", "year",
        "range", "accuracy", "room_id", "location", "responsible",
        "status", "verification_date", "verification_due",
        "commissioned", "notes",
    ],
    "personnel": [
        "position", "phone", "email", "education", "specialization",
        "hired", "training", "training_date", "training_due",
        "certificate", "certificate_due", "notes",
    ],
    "room": [
        "number", "area", "purpose", "address", "ownership",
        "contract_due", "conditions", "notes",
    ],
}

DATE_FIELDS = {
    "verification_date", "verification_due", "commissioned",
    "hired", "training_date", "training_due", "certificate_due",
    "contract_due",
}


class RecordService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = RecordRepository(db)
        self.audit_repository = AuditRepository(db)

    @staticmethod
    def _clean_text(value, label: str, max_length: int = 1000) -> str:
        if value is None:
            return ""

        if not isinstance(value, (str, int, float)):
            raise ValueError(f"Поле «{label}» должно быть текстом")

        result = str(value).strip()

        if len(result) > max_length:
            raise ValueError(f"Поле «{label}» слишком длинное")

        return result

    @staticmethod
    def _validate_date(value: str, label: str) -> None:
        if not value:
            return

        try:
            date.fromisoformat(value)
        except ValueError:
            raise ValueError(f"Некорректная дата в поле «{label}»")

    def _validate_data(self, record_type: str, data: dict) -> dict[str, str]:
        if not isinstance(data, dict):
            raise ValueError("Данные карточки должны быть объектом")

        if record_type not in RECORD_FIELDS:
            raise ValueError("Неизвестный тип реестра")

        clean = {}

        for field in RECORD_FIELDS[record_type]:
            max_length = 5000 if field == "notes" else 1000
            clean[field] = self._clean_text(
                data.get(field),
                field,
                max_length,
            )

        for field in DATE_FIELDS.intersection(clean):
            self._validate_date(clean[field], field)

        if record_type == "equipment":
            if clean["kind"] not in {"measurement", "testing"}:
                raise ValueError("Укажите корректный вид оборудования")

            if clean["status"] not in {
                "active", "repair", "reserve", "retired"
            }:
                raise ValueError("Укажите корректное состояние оборудования")

            if not clean["inventory"]:
                raise ValueError("Укажите инвентарный номер")

        elif record_type == "personnel":
            if not clean["position"]:
                raise ValueError("Укажите должность")

        elif record_type == "room":
            if clean["area"]:
                try:
                    area = float(clean["area"])
                except ValueError:
                    raise ValueError("Площадь должна быть положительным числом")

                if not math.isfinite(area) or area <= 0:
                    raise ValueError("Площадь должна быть положительным числом")

            if clean["ownership"] and clean["ownership"] not in {
                "owned", "rented", "other"
            }:
                raise ValueError("Укажите корректное основание пользования")

        return clean

    async def _check_branch(self, branch_id: str) -> Branch:
        result = await self.db.execute(
            select(Branch).where(Branch.id == branch_id)
        )
        branch = result.scalar_one_or_none()

        if not branch:
            raise ValueError("Точка не найдена")

        return branch

    async def _check_room(self, room_id: str, branch_id: str) -> None:
        result = await self.db.execute(
            select(Record).where(
                Record.id == room_id,
                Record.type == "room",
            )
        )
        room = result.scalar_one_or_none()

        if (
            room is None
            or room.branch_id != branch_id
            or room.archived
        ):
            raise ValueError("Выберите действующее помещение этой точки")

    async def _check_inventory(
        self,
        inventory: str,
        branch_id: str,
        exclude_id: str | None = None,
    ) -> None:
        result = await self.db.execute(
            select(Record).where(
                Record.branch_id == branch_id,
                Record.type == "equipment",
            )
        )

        for record in result.scalars().all():
            if record.id == exclude_id:
                continue

            try:
                stored = json.loads(record.data)
            except (TypeError, json.JSONDecodeError):
                continue

            if stored.get("inventory") == inventory:
                raise ValueError(
                    "В этой точке уже есть оборудование "
                    "с таким инвентарным номером"
                )

    async def _check_room_archive(
        self,
        room_id: str,
        branch_id: str,
    ) -> None:
        result = await self.db.execute(
            select(Record).where(
                Record.branch_id == branch_id,
                Record.type == "equipment",
                Record.archived.is_(False),
            )
        )

        for equipment in result.scalars().all():
            try:
                data = json.loads(equipment.data)
            except (TypeError, json.JSONDecodeError):
                continue

            if data.get("room_id") == room_id:
                raise ValueError(
                    "Сначала переместите оборудование из этого помещения"
                )

    async def get_all(self):
        return await self.repository.get_all()

    async def get_by_id(self, record_id: str):
        return await self.repository.get_by_id(record_id)

    async def get_by_branch(self, branch_id: str):
        return await self.repository.get_by_branch(branch_id)

    async def create(self, data: RecordCreate, actor: str):
        try:
            await self._check_branch(data.branch_id)

            clean = self._validate_data(data.type, data.data)

            if data.type == "equipment":
                await self._check_inventory(
                    clean["inventory"],
                    data.branch_id,
                )

                if clean["room_id"]:
                    await self._check_room(
                        clean["room_id"],
                        data.branch_id,
                    )

            now = datetime.now(timezone.utc)

            record_data = {
                "id": str(uuid4()),
                "branch_id": data.branch_id,
                "type": data.type,
                "name": data.name.strip(),
                "data": json.dumps(
                    clean,
                    ensure_ascii=False,
                ),
                "archived": data.archived,
                "created_at": now,
                "updated_at": now,
            }

            if data.type == "room" and data.archived:
                await self._check_room_archive(
                    record_data["id"],
                    data.branch_id,
                )

            record = await self.repository.create(record_data)

            await self.audit_repository.create({
                "actor": actor,
                "branch_id": record.branch_id,
                "action": "create",
                "description": f"Создана запись: {record.name}",
                "created_at": datetime.now(timezone.utc),
            })

            await self.db.commit()
            await self.db.refresh(record)

            return record

        except Exception:
            await self.db.rollback()
            raise

    async def update(
        self,
        record_id: str,
        data: RecordUpdate,
        actor: str,
    ):
        try:
            record = await self.repository.get_by_id(record_id)

            if not record:
                return None

            update_data = data.model_dump(exclude_unset=True)

            branch_id = update_data.get(
                "branch_id",
                record.branch_id,
            )
            record_type = update_data.get(
                "type",
                record.type,
            )

            if branch_id != record.branch_id or record_type != record.type:
                raise ValueError(
                    "Нельзя переносить запись между точками "
                    "или менять её тип"
                )

            if "name" in update_data:
                name = update_data["name"]
                if name is None or not name.strip():
                    raise ValueError("Укажите название / ФИО")
                record.name = name.strip()

            if "data" in update_data:
                clean = self._validate_data(
                    record_type,
                    update_data["data"],
                )

                if record_type == "equipment":
                    await self._check_inventory(
                        clean["inventory"],
                        branch_id,
                        exclude_id=record.id,
                    )

                    if clean["room_id"]:
                        await self._check_room(
                            clean["room_id"],
                            branch_id,
                        )

                record.data = json.dumps(
                    clean,
                    ensure_ascii=False,
                )

            if "archived" in update_data:
                archived = update_data["archived"]

                if record_type == "room" and archived:
                    await self._check_room_archive(
                        record.id,
                        branch_id,
                    )

                record.archived = archived

            record.updated_at = datetime.now(timezone.utc)

            await self.audit_repository.create({
                "actor": actor,
                "branch_id": record.branch_id,
                "action": "update",
                "description": f"Обновлена запись: {record.name}",
                "created_at": datetime.now(timezone.utc),
            })

            await self.db.commit()
            await self.db.refresh(record)

            return record

        except Exception:
            await self.db.rollback()
            raise

    async def archive(self, record_id: str, actor: str):
        return await self.update(
            record_id,
            RecordUpdate(archived=True),
            actor=actor,
        )

    async def restore(self, record_id: str, actor: str):
        return await self.update(
            record_id,
            RecordUpdate(archived=False),
            actor=actor,
        )

    async def delete(self, record_id: str, actor: str):
        try:
            record = await self.repository.get_by_id(record_id)

            if not record:
                return None

            monitoring_result = await self.db.execute(
                select(Monitoring.id)
                .where(
                    (Monitoring.equipment_id == record_id)
                    | (Monitoring.room_id == record_id)
                )
                .limit(1)
            )

            if monitoring_result.scalar_one_or_none() is not None:
                raise ValueError(
                    "Нельзя удалить запись: с ней связаны отчёты мониторинга"
                )

            files_result = await self.db.execute(
                select(FileModel.id)
                .where(
                    FileModel.owner_type == "record",
                    FileModel.owner_id == record_id,
                )
                .limit(1)
            )

            if files_result.scalar_one_or_none() is not None:
                raise ValueError(
                    "Нельзя удалить запись: к ней прикреплены файлы"
                )

            await self.audit_repository.create({
                "actor": actor,
                "branch_id": record.branch_id,
                "action": "record.delete",
                "description": (
                    f"Удалена запись: {record.name} ({record.type})"
                ),
                "created_at": datetime.now(timezone.utc),
            })

            await self.repository.delete(record)
            await self.db.commit()

            return True

        except Exception:
            await self.db.rollback()
            raise
