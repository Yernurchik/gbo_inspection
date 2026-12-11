import 'server-only';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dataDirectory } from '@/shared/config/server';
import { join } from 'node:path';
const globalDb = globalThis as typeof globalThis & { gboDb?: DatabaseSync };
export function database(): DatabaseSync {
  if (!globalDb.gboDb) {
    mkdirSync(dataDirectory, { recursive: true, mode: 0o700 });
    const db = new DatabaseSync(join(dataDirectory, 'registry.sqlite'));
    db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, address TEXT NOT NULL,
      manager TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('pending','active','rejected')), created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','member')), branch_id TEXT REFERENCES branches(id),
      active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), csrf TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(id),
      type TEXT NOT NULL CHECK(type IN ('equipment','personnel','room')), name TEXT NOT NULL,
      data TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS records_branch ON records(branch_id, type);
    CREATE TABLE IF NOT EXISTS monitoring (
      id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(id), equipment_id TEXT NOT NULL REFERENCES records(id),
      room_id TEXT NOT NULL REFERENCES records(id), period TEXT NOT NULL, location TEXT NOT NULL, condition TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '', author_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL,
      UNIQUE(equipment_id, period)
    );
    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(id), owner_type TEXT NOT NULL,
      owner_id TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, expires TEXT NOT NULL DEFAULT '',
      mime TEXT NOT NULL, size INTEGER NOT NULL, storage_name TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS files_owner ON files(owner_type, owner_id);
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, branch_id TEXT, action TEXT NOT NULL,
      description TEXT NOT NULL, created_at TEXT NOT NULL
    );
    `);
    db.exec('BEGIN IMMEDIATE');
    try {
      const columns = db.prepare('PRAGMA table_info(users)').all();
      if (!columns.some((column) => column.name === 'username'))
        db.exec('ALTER TABLE users ADD COLUMN username TEXT COLLATE NOCASE');
      db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username COLLATE NOCASE)
        WHERE username IS NOT NULL;
        PRAGMA user_version=2;`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      db.close();
      throw error;
    }
    globalDb.gboDb = db;
  }
  return globalDb.gboDb;
}
export function query<T>(sql: string, ...params: SQLInputValue[]): T[] {
  return database()
    .prepare(sql)
    .all(...params) as unknown as T[];
}
export function first<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
  return database()
    .prepare(sql)
    .get(...params) as unknown as T | undefined;
}
export function execute(sql: string, ...params: SQLInputValue[]) {
  return database()
    .prepare(sql)
    .run(...params);
}
export function transaction<T>(operation: () => T): T {
  database().exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    database().exec('COMMIT');
    return result;
  } catch (error) {
    database().exec('ROLLBACK');
    throw error;
  }
}
