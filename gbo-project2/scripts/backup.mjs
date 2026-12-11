import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, copyFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(process.env.DATA_DIR || join(root, 'data'));
if (!existsSync(join(source, 'registry.sqlite')))
  throw new Error('Сначала запустите приложение и создайте реестр.');
const target = join(
  root,
  'backups',
  `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(3).toString('hex')}`,
);
mkdirSync(join(target, 'uploads'), { recursive: true, mode: 0o700 });
const live = new DatabaseSync(join(source, 'registry.sqlite'), { readOnly: true });
try {
  await backup(live, join(target, 'registry.sqlite'));
} finally {
  live.close();
}
const snapshot = new DatabaseSync(join(target, 'registry.sqlite'));
const files = snapshot.prepare('SELECT storage_name FROM files').all();
snapshot.exec('DELETE FROM sessions; PRAGMA wal_checkpoint(TRUNCATE);');
snapshot.close();
for (const file of files)
  copyFileSync(
    join(source, 'uploads', file.storage_name),
    join(target, 'uploads', file.storage_name),
  );
writeFileSync(
  join(target, 'restore.txt'),
  'Восстановление: остановите сервер. Сохраните текущую папку data отдельно. Скопируйте registry.sqlite и uploads из этой резервной копии в новую папку data. Запустите сервер. После восстановления войдите заново.\n',
);
console.log(`Резервная копия: ${target}\nФайлов: ${files.length}`);
