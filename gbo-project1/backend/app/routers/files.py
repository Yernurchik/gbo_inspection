
from urllib.parse import quote

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Request,
    UploadFile,
)
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.storage import read_content
from app.db.database import get_db
from app.dependencies.auth import get_current_session
from app.models.session import Session
from app.services.file import FileService


router = APIRouter(
    prefix="/api/files",
    tags=["Files"],
)


@router.post("", status_code=201)
async def upload_files(
    owner_type: str = Form(...),
    owner_id: str = Form(...),
    category: str = Form(...),
    expires: str = Form(""),
    files: list[UploadFile] = File(...),
    current_session: Session = Depends(get_current_session),
    db: AsyncSession = Depends(get_db),
):
    try:
        service = FileService(db)

        return await service.upload(
            user=current_session.user,
            owner_type=owner_type,
            owner_id=owner_id,
            category=category,
            expires=expires,
            uploads=files,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    finally:
        for upload in files:
            await upload.close()


@router.get("/{file_id}")
async def download_file(
    file_id: str,
    request: Request,
    current_session: Session = Depends(get_current_session),
    db: AsyncSession = Depends(get_db),
):
    service = FileService(db)
    file = await service.get_by_id(file_id)

    if file is None:
        raise HTTPException(
            status_code=404,
            detail="Файл не найден",
        )

    user = current_session.user

    if user.role != "admin" and user.branch_id != file.branch_id:
        raise HTTPException(
            status_code=403,
            detail="Нет доступа к этому файлу",
        )

    try:
        content = read_content(file.storage_name)

    except FileNotFoundError as error:
        raise HTTPException(
            status_code=404,
            detail="Файл отсутствует в хранилище",
        ) from error

    is_download = "download" in request.query_params

    is_word = file.mime in {
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }

    disposition = (
        "attachment"
        if is_download or is_word
        else "inline"
    )

    filename = quote(file.name, safe="")

    return Response(
        content=content,
        media_type=file.mime,
        headers={
            "Content-Length": str(len(content)),
            "Content-Disposition": (
                f"{disposition}; filename*=UTF-8''{filename}"
            ),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox; default-src 'none'",
        },
    )
