import json

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.dependencies.auth import get_current_user
from app.models.audit import Audit
from app.models.branch import Branch
from app.models.file import FileModel
from app.models.monitoring import Monitoring
from app.models.record import Record
from app.models.user import User


router = APIRouter(tags=["State"])


@router.get("/api/state")
async def get_state(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    is_admin = current_user.role == "admin"
    branch_id = current_user.branch_id

    if not is_admin and not branch_id:
        return {
            "branches": [],
            "records": [],
            "monitoring": [],
            "files": [],
            "users": [],
            "audit": [],
        }

    branches_query = select(Branch).order_by(Branch.created_at.desc())

    if not is_admin:
        branches_query = branches_query.where(Branch.id == branch_id)

    branches_result = await db.execute(branches_query)
    branches = branches_result.scalars().all()

    records_query = select(Record).order_by(Record.created_at.desc())

    if not is_admin:
        records_query = records_query.where(Record.branch_id == branch_id)

    records_result = await db.execute(records_query)
    records = []

    for record in records_result.scalars().all():
        try:
            data = json.loads(record.data)
        except (TypeError, json.JSONDecodeError):
            data = {}

        records.append({
            "id": record.id,
            "branch_id": record.branch_id,
            "type": record.type,
            "name": record.name,
            "data": data,
            "archived": int(record.archived),
            "created_at": record.created_at,
            "updated_at": record.updated_at,
        })

    monitoring_query = select(Monitoring).order_by(
        Monitoring.period.desc(),
        Monitoring.created_at.desc(),
    )

    if not is_admin:
        monitoring_query = monitoring_query.where(
            Monitoring.branch_id == branch_id
        )

    monitoring_result = await db.execute(monitoring_query)
    monitoring = [
        {
            "id": item.id,
            "branch_id": item.branch_id,
            "equipment_id": item.equipment_id,
            "room_id": item.room_id,
            "period": item.period,
            "location": item.location,
            "condition": item.condition,
            "notes": item.notes,
            "author_id": item.author_id,
            "author_name": item.author_name,
            "created_at": item.created_at,
        }
        for item in monitoring_result.scalars().all()
    ]

    files_query = select(FileModel).order_by(FileModel.created_at.desc())

    if not is_admin:
        files_query = files_query.where(FileModel.branch_id == branch_id)

    files_result = await db.execute(files_query)
    files = [
        {
            "id": item.id,
            "branch_id": item.branch_id,
            "owner_type": item.owner_type,
            "owner_id": item.owner_id,
            "name": item.name,
            "category": item.category,
            "expires": item.expires,
            "mime": item.mime,
            "size": item.size,
            "created_at": item.created_at,
        }
        for item in files_result.scalars().all()
    ]

    users = []

    if is_admin:
        users_result = await db.execute(
            select(User).order_by(User.created_at.desc())
        )

        users = [
            {
                "id": item.id,
                "name": item.name,
                "email": item.email,
                "username": item.username,
                "role": item.role,
                "branch_id": item.branch_id,
                "active": item.active,
                "created_at": item.created_at,
            }
            for item in users_result.scalars().all()
        ]

    audit_query = (
        select(Audit)
        .order_by(Audit.id.desc())
        .limit(100)
    )

    if not is_admin:
        audit_query = audit_query.where(Audit.branch_id == branch_id)

    audit_result = await db.execute(audit_query)
    audit = [
        {
            "id": item.id,
            "actor": item.actor,
            "branch_id": item.branch_id,
            "action": item.action,
            "description": item.description,
            "created_at": item.created_at,
        }
        for item in audit_result.scalars().all()
    ]

    return {
        "branches": branches,
        "records": records,
        "monitoring": monitoring,
        "files": files,
        "users": users,
        "audit": audit,
    }
