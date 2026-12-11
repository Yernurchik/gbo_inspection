
import asyncio
import sqlite3
from datetime import datetime
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import settings


# Исходная SQLite-база
SOURCE_DB = (
    Path.home()
    / "Загрузки/Telegram Desktop/gbo_work/data/registry.sqlite"
)

# Таблицы и порядок переноса.
# Порядок важен из-за внешних ключей.
TABLES = [
    "branches",
    "users",
    "records",
    "sessions",
    "monitoring",
    "files",
    "audit",
]

BOOLEAN_COLUMNS = {
    "users": ["active"],
    "records": ["archived"],
}

DATETIME_COLUMNS = {
    "branches": ["created_at"],
    "users": ["created_at"],
    "records": ["created_at", "updated_at"],
    "monitoring": ["created_at"],
    "files": ["created_at"],
    "audit": ["created_at"],
}


def convert_value(table, column, value):
    if value is None:
        return None

    # SQLite INTEGER 0/1 -> PostgreSQL BOOLEAN
    if column in BOOLEAN_COLUMNS.get(table, []):
        return bool(value)

    # ISO 8601 -> Python datetime
    if column in DATETIME_COLUMNS.get(table, []):
        return datetime.fromisoformat(
            value.replace("Z", "+00:00")
        )

    # Остальные значения сохраняем без преобразований
    return value


def read_sqlite_data():
    if not SOURCE_DB.is_file():
        raise FileNotFoundError(
            f"SQLite база не найдена: {SOURCE_DB}"
        )

    connection = sqlite3.connect(
        f"file:{SOURCE_DB}?mode=ro",
        uri=True,
    )

    connection.row_factory = sqlite3.Row

    try:
        errors = connection.execute(
            "PRAGMA foreign_key_check"
        ).fetchall()

        if errors:
            raise RuntimeError(
                f"В SQLite обнаружены нарушения FK: {errors}"
            )

        data = {}

        for table in TABLES:
            rows = connection.execute(
                f'SELECT * FROM "{table}"'
            ).fetchall()

            data[table] = []

            for row in rows:
                item = dict(row)

                for column, value in item.items():
                    item[column] = convert_value(
                        table,
                        column,
                        value,
                    )

                data[table].append(item)

            print(f"SQLite: {table}: {len(rows)} записей")

        return data

    finally:
        connection.close()


async def migrate():
    data = read_sqlite_data()

    engine = create_async_engine(
        settings.DATABASE_URL,
        echo=False,
        pool_pre_ping=True,
    )

    try:
        async with engine.begin() as connection:

            # Не допускаем повторный перенос поверх существующих данных.
            for table in TABLES:
                result = await connection.execute(
                    text(f'SELECT COUNT(*) FROM "{table}"')
                )

                count = result.scalar_one()

                if count != 0:
                    raise RuntimeError(
                        f"Таблица {table} уже содержит "
                        f"{count} записей. Перенос отменён."
                    )

            # Переносим данные в правильном порядке.
            for table in TABLES:
                rows = data[table]

                if not rows:
                    print(f"PostgreSQL: {table}: 0 записей")
                    continue

                columns = list(rows[0].keys())

                column_sql = ", ".join(
                    f'"{column}"' for column in columns
                )

                values_sql = ", ".join(
                    f":{column}" for column in columns
                )

                query = text(
                    f'INSERT INTO "{table}" '
                    f'({column_sql}) '
                    f'VALUES ({values_sql})'
                )

                await connection.execute(query, rows)

                print(
                    f"PostgreSQL: {table}: "
                    f"{len(rows)} записей перенесено"
                )

            # После ручной вставки ID обновляем sequence таблицы audit.
            await connection.execute(text("""
                SELECT setval(
                    pg_get_serial_sequence('audit', 'id'),
                    COALESCE((SELECT MAX(id) FROM audit), 1),
                    EXISTS(SELECT 1 FROM audit)
                )
            """))

            # Финальная проверка количества строк.
            for table in TABLES:
                result = await connection.execute(
                    text(f'SELECT COUNT(*) FROM "{table}"')
                )

                actual = result.scalar_one()
                expected = len(data[table])

                if actual != expected:
                    raise RuntimeError(
                        f"Проверка {table} не пройдена: "
                        f"ожидалось {expected}, получено {actual}"
                    )

                print(
                    f"Проверка OK: {table}: {actual}"
                )

        print("\nМиграция успешно завершена!")

    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(migrate())
