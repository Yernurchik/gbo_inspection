import re
import zipfile
from io import BytesIO
from pathlib import Path
from uuid import uuid4


UPLOAD_DIRECTORY = (
    Path(__file__).resolve().parents[2]
    / "storage"
    / "uploads"
)

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_TOTAL_SIZE = 30 * 1024 * 1024
MAX_FILES = 10

IMAGE_MIMES = {
    "image/jpeg",
    "image/png",
    "image/webp",
}

DOCUMENT_MIMES = {
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


def sanitize_filename(filename: str) -> str:
    name = Path(filename or "file").name
    name = re.sub(r"[\r\n/\\]", "_", name)
    return name[:200] or "file"


def detect_mime(content: bytes) -> str | None:
    if content.startswith(b"%PDF-"):
        return "application/pdf"

    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"

    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"

    if (
        len(content) >= 12
        and content[:4] == b"RIFF"
        and content[8:12] == b"WEBP"
    ):
        return "image/webp"

    # Microsoft Word .doc
    if content.startswith(bytes.fromhex("D0CF11E0A1B11AE1")):
        return "application/msword"

    # Microsoft Word .docx
    try:
        with zipfile.ZipFile(BytesIO(content)) as archive:
            names = set(archive.namelist())

            if (
                "[Content_Types].xml" in names
                and "word/document.xml" in names
            ):
                return (
                    "application/vnd.openxmlformats-officedocument."
                    "wordprocessingml.document"
                )
    except (zipfile.BadZipFile, OSError):
        pass

    return None


def validate_content(
    filename: str,
    content: bytes,
    photo_only: bool = False,
) -> dict:
    if not content:
        raise ValueError("Выберите непустой файл")

    if len(content) > MAX_FILE_SIZE:
        raise ValueError(
            "Размер одного файла не должен превышать 10 МБ"
        )

    mime = detect_mime(content)

    if photo_only:
        if mime not in IMAGE_MIMES:
            raise ValueError(
                "Для мониторинга нужны фотографии JPG, PNG или WebP"
            )
    elif mime not in IMAGE_MIMES | DOCUMENT_MIMES:
        raise ValueError(
            "Разрешены PDF, Word (.doc, .docx), JPG, PNG и WebP"
        )

    return {
        "name": sanitize_filename(filename),
        "mime": mime,
        "size": len(content),
        "content": content,
    }


def save_content(content: bytes) -> tuple[str, Path]:
    UPLOAD_DIRECTORY.mkdir(
        parents=True,
        exist_ok=True,
        mode=0o700,
    )

    storage_name = str(uuid4())
    path = UPLOAD_DIRECTORY / storage_name

    with path.open("xb") as file:
        file.write(content)

    path.chmod(0o600)

    return storage_name, path


def delete_content(storage_name: str) -> None:
    # Используем только имя файла из БД, не принимаем путь от клиента.
    if Path(storage_name).name != storage_name:
        return

    path = UPLOAD_DIRECTORY / storage_name
    path.unlink(missing_ok=True)


def read_content(storage_name: str) -> bytes:
    if Path(storage_name).name != storage_name:
        raise FileNotFoundError("Файл не найден")

    path = UPLOAD_DIRECTORY / storage_name

    if not path.is_file():
        raise FileNotFoundError("Файл отсутствует в хранилище")

    return path.read_bytes()