
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.monitoring import Monitoring


class MonitoringRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_all(self) -> list[Monitoring]:
        result = await self.db.execute(
            select(Monitoring).order_by(
                Monitoring.created_at.desc()
            )
        )
        return list(result.scalars().all())

    async def get_by_id(
        self,
        monitoring_id: str,
    ) -> Monitoring | None:
        result = await self.db.execute(
            select(Monitoring).where(
                Monitoring.id == monitoring_id
            )
        )
        return result.scalar_one_or_none()

    async def get_by_branch(
        self,
        branch_id: str,
    ) -> list[Monitoring]:
        result = await self.db.execute(
            select(Monitoring)
            .where(Monitoring.branch_id == branch_id)
            .order_by(Monitoring.created_at.desc())
        )
        return list(result.scalars().all())

    async def get_by_equipment(
        self,
        equipment_id: str,
    ) -> list[Monitoring]:
        result = await self.db.execute(
            select(Monitoring)
            .where(Monitoring.equipment_id == equipment_id)
            .order_by(Monitoring.created_at.desc())
        )
        return list(result.scalars().all())

    async def get_by_room(
        self,
        room_id: str,
    ) -> list[Monitoring]:
        result = await self.db.execute(
            select(Monitoring)
            .where(Monitoring.room_id == room_id)
            .order_by(Monitoring.created_at.desc())
        )
        return list(result.scalars().all())

    async def get_by_equipment_and_period(
        self,
        equipment_id: str,
        period: str,
    ) -> Monitoring | None:
        result = await self.db.execute(
            select(Monitoring).where(
                Monitoring.equipment_id == equipment_id,
                Monitoring.period == period,
            )
        )
        return result.scalar_one_or_none()

    async def has_later_report(
        self,
        equipment_id: str,
        period: str,
    ) -> bool:
        result = await self.db.execute(
            select(Monitoring.id)
            .where(
                Monitoring.equipment_id == equipment_id,
                Monitoring.period > period,
            )
            .limit(1)
        )
        return result.scalar_one_or_none() is not None

    async def create(self, data: dict) -> Monitoring:
        monitoring = Monitoring(**data)

        self.db.add(monitoring)
        await self.db.flush()
        await self.db.refresh(monitoring)

        return monitoring

    async def update(
        self,
        monitoring: Monitoring,
        data: dict,
    ) -> Monitoring:
        for key, value in data.items():
            setattr(monitoring, key, value)

        await self.db.flush()
        await self.db.refresh(monitoring)

        return monitoring

    async def delete(self, monitoring: Monitoring) -> None:
        await self.db.delete(monitoring)
        await self.db.flush()
