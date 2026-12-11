import 'server-only';
import { first } from '@/shared/db';
import { fail, text } from '@/shared/lib/validation';
import type { RegistryRecord, RecordType, StoredRecord } from './model/types';
export function getRecord(
  user: { role: string; branch_id: string | null },
  id: unknown,
  type?: RecordType,
): RegistryRecord {
  const key = text(id, 'Запись', 100, true);
  const r = first<StoredRecord>('SELECT * FROM records WHERE id=?', key);
  if (!r || (type && r.type !== type)) fail(404, 'Запись не найдена');
  if (user.role !== 'admin' && user.branch_id !== r.branch_id)
    fail(403, 'Нет доступа к этой точке');
  return { ...r, data: JSON.parse(r.data) as Record<string, string> };
}
