
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.record import (
    RecordCreate,
    RecordUpdate,
    RecordResponse,
)
from app.services.record import RecordService


router = APIRouter(
    prefix="/api/records",
    tags=["Records"],
)


def check_branch_access(user: User, branch_id: str) -> None:
    if user.role != "admin" and user.branch_id != branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Нет доступа к этой точке",
        )


def handle_record_error(error: ValueError) -> None:
    message = str(error)

    if (
        "уже есть оборудование" in message.lower()
        or "сначала переместите оборудование" in message.lower()
        or "связаны отчёты" in message.lower()
        or "прикреплены файлы" in message.lower()
    ):
        code = status.HTTP_409_CONFLICT
    elif "не найдена" in message.lower():
        code = status.HTTP_404_NOT_FOUND
    else:
        code = status.HTTP_400_BAD_REQUEST

    raise HTTPException(status_code=code, detail=message)


@router.get("", response_model=list[RecordResponse])
async def get_records(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = RecordService(db)

    if user.role == "admin":
        return await service.get_all()

    if not user.branch_id:
        return []

    return await service.get_by_branch(user.branch_id)


@router.get("/{record_id}", response_model=RecordResponse)
async def get_record(
    record_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    record = await RecordService(db).get_by_id(record_id)

    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Запись не найдена",
        )

    check_branch_access(user, record.branch_id)

    return record


@router.post(
    "",
    response_model=RecordResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_record(
    data: RecordCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    check_branch_access(user, data.branch_id)

    service = RecordService(db)

    try:
        record = await service.create(data, actor=user.name)
    except ValueError as error:
        handle_record_error(error)

    return record


@router.patch("/{record_id}", response_model=RecordResponse)
async def update_record(
    record_id: str,
    data: RecordUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = RecordService(db)

    existing = await service.get_by_id(record_id)

    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Запись не найдена",
        )

    check_branch_access(user, existing.branch_id)

    try:
        record = await service.update(
            record_id,
            data,
            actor=user.name,
        )
    except ValueError as error:
        handle_record_error(error)

    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Запись не найдена",
        )

    return record

@router.delete("/{record_id}")
async def delete_record(
    record_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = RecordService(db)

    existing = await service.get_by_id(record_id)

    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Запись не найдена",
        )

    check_branch_access(user, existing.branch_id)

    try:
        await service.delete(record_id, actor=user.name)
    except ValueError as error:
        handle_record_error(error)

    return {"deleted": True}
