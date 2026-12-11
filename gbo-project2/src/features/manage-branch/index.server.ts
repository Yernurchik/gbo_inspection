import 'server-only';
import { randomUUID } from 'node:crypto';
import { execute } from '@/shared/db';
import { readJson, json } from '@/shared/lib/server-http';
import { choice } from '@/shared/lib/validation';
import { authorizeBranch, branchData } from '@/entities/branch/index.server';
import { requireAdmin } from '@/entities/session/index.server';
import type { User } from '@/entities/session';
import { audit } from '@/entities/audit/index.server';
export async function saveBranch(request: Request, user: User, id?: string) {
  requireAdmin(user);
  const data = await readJson(request);
  const old = id ? authorizeBranch(user, id) : null;
  const b = branchData({ ...old, ...data });
  const status = choice(
    data.status || old?.status || 'active',
    ['active', 'pending', 'rejected'],
    'статус точки',
  );
  const key = old?.id || randomUUID();
  if (old)
    execute(
      'UPDATE branches SET name=?,city=?,address=?,manager=?,phone=?,status=? WHERE id=?',
      ...b,
      status,
      key,
    );
  else
    execute(
      'INSERT INTO branches VALUES(?,?,?,?,?,?,?,?)',
      key,
      ...b,
      status,
      new Date().toISOString(),
    );
  audit(
    user.name,
    old ? 'update' : 'create',
    `${old ? 'Обновлена' : 'Создана'} точка: ${b[0]}`,
    key,
  );
  return json({ id: key }, old ? 200 : 201);
}
