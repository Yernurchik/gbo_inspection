import json
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.storage import (
    MAX_FILES,
    MAX_TOTAL_SIZE,
    delete_content,
    save_content,
    validate_content,
)
from app.models.audit import Audit
from app.models.file import FileModel
from app.models.monitoring import Monitoring
from app.models.record import Record
from app.models.user import User
from app.repositories.monitoring import MonitoringRepository
from app.schemas.monitoring import MonitoringSubmit


class DuplicateMonitoringError(ValueError):
    pass


class MonitoringService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = MonitoringRepository(db)

    async def get_all(self):
        return await self.repository.get_all()

    async def get_by_id(self, monitoring_id: str):
        return await self.repository.get_by_id(monitoring_id)

    async def get_by_branch(self, branch_id: str):
        return await self.repository.get_by_branch(branch_id)

    async def get_by_equipment(self, equipment_id: str):
        return await self.repository.get_by_equipment(equipment_id)

    async def get_by_room(self, room_id: str):
        return await self.repository.get_by_room(room_id)

    @staticmethod
    def validate_period(period: str):
        current = datetime.now().astimezone().strftime("%Y-%m")

        if (
            len(period) != 7
            or period < "2000-01"
            or period > current
        ):
            raise ValueError(
                "Выберите текущий или прошедший месяц"
            )

    async def create_report(
        self,
        user: User,
        data: MonitoringSubmit,
        photos: list[UploadFile],
    ):
        saved_paths = []

        try:
            if not 1 <= len(photos) <= MAX_FILES:
                raise ValueError(
                    "Приложите от 1 до 10 фотографий места установки"
                )

            self.validate_period(data.period)

            # Оборудование.

            result = await self.db.execute(
                select(Record).where(
                    Record.id == data.equipment_id,
                    Record.type == "equipment",
                )
            )
            equipment = result.scalar_one_or_none()

            if equipment is None:
                raise ValueError("Оборудование не найдено")

            if equipment.archived:
                raise ValueError(
                    "Оборудование выведено из эксплуатации"
                )

            try:
                equipment_data = json.loads(equipment.data)
            except (TypeError, json.JSONDecodeError):
                raise ValueError(
                    "Некорректные данные оборудования"
                )

            if equipment_data.get("status") == "retired":
                raise ValueError(
                    "Оборудование выведено из эксплуатации"
                )

            if (
                user.role != "admin"
                and user.branch_id != equipment.branch_id
            ):
                raise ValueError(
                    "Нет доступа к этому филиалу"
                )

            # Помещение.

            result = await self.db.execute(
                select(Record).where(
                    Record.id == data.room_id,
                    Record.type == "room",
                )
            )
            room = result.scalar_one_or_none()

            if (
                room is None
                or room.archived
                or room.branch_id != equipment.branch_id
            ):
                raise ValueError(
                    "Выберите действующее помещение этой точки"
                )

            # Уникальность отчёта.

            existing = await self.repository.get_by_equipment_and_period(
                equipment.id,
                data.period,
            )

            if existing:
                raise DuplicateMonitoringError(
                    "Отчёт за этот месяц уже сохранён"
                )

            # Фотографии.

            validated_photos = []
            total_size = 0

            for photo in photos:
                content = await photo.read(10 * 1024 * 1024 + 1)

                file_data = validate_content(
                    photo.filename or "photo",
                    content,
                    photo_only=True,
                )

                total_size += file_data["size"]

                if total_size > MAX_TOTAL_SIZE:
                    raise ValueError(
                        "Общий размер фотографий не должен превышать 30 МБ"
                    )

                validated_photos.append(file_data)

            now = datetime.now(timezone.utc)
            monitoring_id = str(uuid4())

            monitoring = Monitoring(
                id=monitoring_id,
                branch_id=equipment.branch_id,
                equipment_id=equipment.id,
                room_id=room.id,
                period=data.period,
                location=data.location.strip(),
                condition=data.condition,
                notes=data.notes.strip(),
                author_id=user.id,
                author_name=user.name,
                created_at=now,
            )

            self.db.add(monitoring)
            await self.db.flush()

            # Метаданные и физические файлы.

            for photo in validated_photos:
                storage_name, path = save_content(
                    photo["content"]
                )
                saved_paths.append(path)

                self.db.add(
                    FileModel(
                        id=str(uuid4()),
                        branch_id=equipment.branch_id,
                        owner_type="monitoring",
                        owner_id=monitoring_id,
                        name=photo["name"],
                        category="monitoring",
                        expires="",
                        mime=photo["mime"],
                        size=photo["size"],
                        storage_name=storage_name,
                        created_at=now,
                    )
                )

            # Проверяем, есть ли более поздний отчёт.

            has_later = await self.repository.has_later_report(
                equipment.id,
                data.period,
            )

            if not has_later:
                equipment_data["room_id"] = room.id
                equipment_data["location"] = data.location.strip()

                equipment.data = json.dumps(
                    equipment_data,
                    ensure_ascii=False,
                )
                equipment.updated_at = now

            # Аудит.

            self.db.add(
                Audit(
                    actor=user.name,
                    branch_id=equipment.branch_id,
                    action="monitoring",
                    description=(
                        f"Мониторинг: {equipment.name}, {data.period}"
                    ),
                    created_at=now,
                )
            )

            await self.db.commit()

            return {"id": monitoring_id}

        except IntegrityError as error:
            await self.db.rollback()

            for path in saved_paths:
                path.unlink(missing_ok=True)

            raise DuplicateMonitoringError(
                "Отчёт за этот месяц уже сохранён"
            ) from error

        except Exception:
            await self.db.rollback()

            for path in saved_paths:
                path.unlink(missing_ok=True)

            raise