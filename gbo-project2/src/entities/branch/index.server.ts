import 'server-only';
import { first } from '@/shared/db';
import { fail, text } from '@/shared/lib/validation';
import type { Branch } from './model/types';
export function authorizeBranch(
  user: { role: string; branch_id: string | null },
  id: unknown,
): Branch {
  const branchId = text(id, 'Точка', 100, true);
  const branch = first<Branch>('SELECT * FROM branches WHERE id=?', branchId);
  if (!branch) fail(404, 'Точка не найдена');
  if (user.role !== 'admin' && user.branch_id !== branchId) fail(403, 'Нет доступа к этой точке');
  return branch;
}
export function branchData(
  data: Record<string, unknown>,
): [string, string, string, string, string] {
  return [
    text(data.name, 'Название точки', 160, true),
    text(data.city, 'Город', 100, true),
    text(data.address, 'Адрес', 500, true),
    text(data.manager, 'Ответственный', 160),
    text(data.phone, 'Телефон', 80),
  ];
}
