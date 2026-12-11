import 'server-only';
import { randomUUID } from 'node:crypto';
import { first, execute, transaction } from '@/shared/db';
import { fail, text } from '@/shared/lib/validation';
import { json, readJson } from '@/shared/lib/server-http';
import {
  getSession,
  safeUser,
  credentials,
  passwordHash,
  passwordMatches,
  createSession,
} from '@/entities/session/index.server';
import type { User, Session } from '@/entities/session';
const attempts = new Map<string, { count: number; expires: number }>();
function throttle(action: string, email = '') {
  const key = `${action}:${email}`;
  let entry = attempts.get(key);
  if (!entry || entry.expires < Date.now()) entry = { count: 0, expires: Date.now() + 900000 };
  if (++entry.count > 30) fail(429, 'Слишком много попыток. Попробуйте через 15 минут');
  attempts.set(key, entry);
  if (attempts.size > 10000)
    for (const [k, v] of attempts) if (v.expires < Date.now()) attempts.delete(k);
}
// First-admin setup is a deliberate local installation step, disabled during normal use.
function initialSetupEnabled(request: Request) {
  if (process.env.ALLOW_INITIAL_SETUP !== '1') return false;
  // Next.js uses its bind address in request.url; Docker listens on 0.0.0.0.
  // Check the address used by the browser, with setup still explicitly opt-in.
  try {
    const host = request.headers.get('host');
    const hostname = new URL(host ? `http://${host}` : request.url).hostname;
    return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  } catch {
    return false;
  }
}
export async function authentication(request: Request, action: string): Promise<Response> {
  if (action === 'bootstrap')
    return json({
      needsSetup: initialSetupEnabled(request) && !first('SELECT id FROM users LIMIT 1'),
      user: getSession(request) ? safeUser(getSession(request)!) : null,
      csrf: getSession(request)?.csrf || null,
    });
  const data = await readJson(request);
  if (action === 'setup') {
    throttle(action, text(data.email, 'Почта', 254).toLowerCase());
    if (first('SELECT id FROM users LIMIT 1')) fail(409, 'Администратор уже создан');
    if (!initialSetupEnabled(request))
      fail(403, 'Первичная настройка отключена. Обратитесь к администратору.');
    const d = credentials(data);
    const user = transaction(() => {
      if (first('SELECT id FROM users LIMIT 1')) fail(409, 'Администратор уже создан');
      const id = randomUUID();
      execute(
        'INSERT INTO users(id,email,username,name,password,role,created_at) VALUES(?,?,?,?,?,?,?)',
        id,
        d.email,
        d.username,
        d.name,
        passwordHash(d.password),
        'admin',
        new Date().toISOString(),
      );
      return first<User>('SELECT * FROM users WHERE id=?', id)!;
    });
    const session = createSession(user);
    return json({ user: safeUser(user), csrf: session.csrf }, 201, session.headers);
  }
  if (action === 'login') {
    const identifier = text(
        data.identifier ?? data.email,
        'Логин или почта',
        254,
        true,
      ).toLowerCase(),
      password = text(data.password, 'Пароль', 128, true);
    const user = first<User & { password: string }>(
      identifier.includes('@')
        ? 'SELECT * FROM users WHERE email=?'
        : 'SELECT * FROM users WHERE username=? COLLATE NOCASE',
      identifier,
    );
    throttle(action, user?.id || identifier);
    if (!user || !passwordMatches(password, user.password))
      fail(401, 'Неверный логин, почта или пароль');
    if (!user.active) fail(403, 'Учётная запись отключена');
    if (
      user.role !== 'admin' &&
      first<{ status: string }>('SELECT status FROM branches WHERE id=?', user.branch_id)
        ?.status !== 'active'
    )
      fail(403, 'Доступ к точке закрыт. Обратитесь к администратору.');
    const session = createSession(user);
    return json({ user: safeUser(user), csrf: session.csrf }, 200, session.headers);
  }
  fail(404, 'Маршрут не найден');
}
export async function accountAction(request: Request, action: string, user: Session) {
  if (action === 'logout') {
    execute('DELETE FROM sessions WHERE user_id=? AND csrf=?', user.id, user.csrf);
    return json({ ok: true }, 200, {
      'Set-Cookie': 'gbo_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0',
    });
  }
  const data = await readJson(request);
  if (!passwordMatches(text(data.current, 'Текущий пароль', 128, true), user.password))
    fail(400, 'Текущий пароль неверен');
  const password = text(data.password, 'Новый пароль', 128, true);
  if (password.length < 10) fail(400, 'Минимум 10 символов');
  transaction(() => {
    execute('UPDATE users SET password=? WHERE id=?', passwordHash(password), user.id);
    execute('DELETE FROM sessions WHERE user_id=? AND csrf<>?', user.id, user.csrf);
  });
  return json({ ok: true });
}
