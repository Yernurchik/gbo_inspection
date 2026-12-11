#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="$PROJECT_DIR/backups"
UPLOAD_DIR="$PROJECT_DIR/backend/storage/uploads"

DOCKER="/usr/bin/docker"
PYTHON="/usr/bin/python3"
DATE="/usr/bin/date"
MKDIR="/usr/bin/mkdir"
CHMOD="/usr/bin/chmod"
RM="/usr/bin/rm"
FIND="/usr/bin/find"
MV="/usr/bin/mv"

STAMP="$("$DATE" +%Y%m%d_%H%M%S)"

DB_FINAL="$BACKUP_DIR/gbo_auto_${STAMP}.sql"
UPLOAD_FINAL="$BACKUP_DIR/uploads_auto_${STAMP}.tar.gz"

DB_TEMP="${DB_FINAL}.tmp"
UPLOAD_TEMP="${UPLOAD_FINAL}.tmp"

cleanup() {
    "$RM" -f "$DB_TEMP" "$UPLOAD_TEMP"
}
trap cleanup EXIT

echo "===== GBO AUTOMATIC BACKUP ====="
echo "Timestamp: $STAMP"

cd "$PROJECT_DIR"
"$MKDIR" -p "$BACKUP_DIR"
"$CHMOD" 700 "$BACKUP_DIR"

if [[ ! -d "$UPLOAD_DIR" ]]; then
    echo "ERROR: Upload directory not found"
    exit 1
fi

echo
echo "===== POSTGRESQL BACKUP ====="

"$DOCKER" compose --env-file .env.docker exec -T db \
    sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
    > "$DB_TEMP"

"$PYTHON" - "$DB_TEMP" <<'PYTHON_CHECK'
import sys
from pathlib import Path

path = Path(sys.argv[1])
data = path.read_bytes()

if not data:
    raise SystemExit("ERROR: Empty PostgreSQL backup")

if b"PostgreSQL database dump" not in data[:4096]:
    raise SystemExit("ERROR: Invalid PostgreSQL dump header")

if b"PostgreSQL database dump complete" not in data[-4096:]:
    raise SystemExit("ERROR: PostgreSQL dump is incomplete")

print(f"SQL backup verified: {len(data)} bytes")
PYTHON_CHECK

echo
echo "===== UPLOADS BACKUP ====="

"$PYTHON" - "$UPLOAD_DIR" "$UPLOAD_TEMP" <<'PYTHON_ARCHIVE'
import sys
import tarfile
from pathlib import Path

source = Path(sys.argv[1])
destination = Path(sys.argv[2])

files = [p for p in source.iterdir() if p.is_file()]

with tarfile.open(destination, "w:gz") as archive:
    archive.add(source, arcname="uploads")

with tarfile.open(destination, "r:gz") as archive:
    members = [m for m in archive.getmembers() if m.isfile()]

    for member in members:
        stream = archive.extractfile(member)
        if stream is None:
            raise SystemExit(f"ERROR: Cannot read {member.name}")
        with stream:
            while stream.read(1024 * 1024):
                pass

if len(members) != len(files):
    raise SystemExit("ERROR: Upload archive file count mismatch")

print(f"Uploads verified: {len(members)} files")
PYTHON_ARCHIVE

echo
echo "===== FINALIZE BACKUPS ====="

"$CHMOD" 600 "$DB_TEMP" "$UPLOAD_TEMP"
"$MV" "$DB_TEMP" "$DB_FINAL"
"$MV" "$UPLOAD_TEMP" "$UPLOAD_FINAL"

echo "PostgreSQL: $DB_FINAL"
echo "Uploads:    $UPLOAD_FINAL"

echo
echo "===== REMOVE AUTOMATIC BACKUPS OLDER THAN 14 DAYS ====="

"$FIND" "$BACKUP_DIR" -maxdepth 1 -type f \
    \( -name 'gbo_auto_*.sql' -o -name 'uploads_auto_*.tar.gz' \) \
    -mtime +14 -delete

echo
echo "===== BACKUP COMPLETED SUCCESSFULLY ====="
