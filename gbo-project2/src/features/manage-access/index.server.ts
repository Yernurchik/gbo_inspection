import 'server-only';
import { randomUUID } from 'node:crypto';
import { first, execute, transaction } from '@/shared/db';
import { readJson, json } from '@/shared/lib/server-http';
import { fail, text, choice } from '@/shared/lib/validation';
import {
  requireAdmin,
  credentials,
  passwordHash,
  normalizeUsername,
} from '@/entities/session/index.server';
import { authorizeBranch } from '@/entities/branch/index.server';
import { audit } from '@/entities/audit/index.server';
import type { User } from '@/entities/session';
export async function manageAccess(request: Request, user: User, id?: string) {
  requireAdmin(user);
  const data = await readJson(request);
  if (!id) {
    const c = credentials(data),
      role = data.role === undefined ? 'member' : choice(data.role, ['admin', 'member'], 'роль'),
      branch = role === 'admin' ? null : authorizeBranch(user, data.branch_id).id;
    const key = randomUUID();
    const password = passwordHash(c.password);
    transaction(() => {
      if (first('SELECT id FROM users WHERE email=?', c.email))
        fail(409, 'Эта почта уже зарегистрирована');
      if (c.username && first('SELECT id FROM users WHERE username=? COLLATE NOCASE', c.username))
        fail(409, 'Этот логин уже занят');
      execute(
        'INSERT INTO users(id,email,username,name,password,role,branch_id,created_at) VALUES(?,?,?,?,?,?,?,?)',
        key,
        c.email,
        c.username,
        c.name,
        password,
        role,
        branch,
        new Date().toISOString(),
      );
      audit(
        user.name,
        'create',
        `${role === 'admin' ? 'Создан администратор' : 'Создан пользователь'}: ${c.name}`,
        branch,
      );
    });
    return json({ id: key }, 201);
  }
  const target = first<User>('SELECT * FROM users WHERE id=?', id);
  if (!target) fail(404, 'Пользователь не найден');
  // Changing a login does not grant permission to change an administrator's role/password/access.
  if (Object.hasOwn(data, 'username')) {
    if (Object.keys(data).some((key) => key !== 'username'))
      fail(400, 'Сохраните логин отдельно от других изменений');
    const username = normalizeUsername(data.username);
    transaction(() => {
      if (
        username &&
        first('SELECT id FROM users WHERE username=? COLLATE NOCASE AND id<>?', username, id)
      )
        fail(409, 'Этот логин уже занят');
      execute('UPDATE users SET username=? WHERE id=?', username, id);
      audit(user.name, 'update', `Изменён логин: ${target.name}`, target.branch_id);
    });
    return json({ ok: true });
  }
  if (target.role === 'admin') fail(400, 'Нельзя изменить администратора этим действием');
  let password: string | undefined;
  if (data.password) {
    const value = text(data.password, 'Пароль', 128, true);
    if (value.length < 10) fail(400, 'Минимум 10 символов');
    password = passwordHash(value);
  }
  transaction(() => {
    if (typeof data.active === 'boolean')
      execute('UPDATE users SET active=? WHERE id=?', Number(data.active), id);
    if (password) execute('UPDATE users SET password=? WHERE id=?', password, id);
    execute('DELETE FROM sessions WHERE user_id=?', id);
    audit(user.name, 'update', `Обновлён доступ: ${target.name}`, target.branch_id);
  });
  return json({ ok: true });
}
