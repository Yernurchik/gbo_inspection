from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.dependencies.auth import get_current_session
from app.models.session import Session
from app.schemas.monitoring import MonitoringSubmit
from app.services.monitoring import (
    DuplicateMonitoringError,
    MonitoringService,
)


router = APIRouter(
    prefix="/api/monitoring",
    tags=["Monitoring"],
)


@router.post("", status_code=201)
async def create_monitoring(
    data: str = Form(...),
    photos: list[UploadFile] = File(...),
    current_session: Session = Depends(get_current_session),
    db: AsyncSession = Depends(get_db),
):
    try:
        payload = MonitoringSubmit.model_validate_json(data)

    except ValidationError as error:
        raise HTTPException(
            status_code=400,
            detail="Некорректные данные отчёта",
        ) from error

    try:
        service = MonitoringService(db)

        return await service.create_report(
            user=current_session.user,
            data=payload,
            photos=photos,
        )

    except DuplicateMonitoringError as error:
        raise HTTPException(
            status_code=409,
            detail=str(error),
        ) from error

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    finally:
        for photo in photos:
            await photo.close()