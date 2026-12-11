import 'server-only';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { first, execute } from '@/shared/db';
import { fail, text } from '@/shared/lib/validation';
import type { Session, User } from './model/types';
export function safeUser(user: User): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    username: user.username,
    role: user.role,
    branch_id: user.branch_id,
    active: user.active,
    created_at: user.created_at,
  };
}
export function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
export function passwordMatches(password: string, stored: string) {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(key, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function getSession(request: Request): Session | null {
  const token = (request.headers.get('cookie') || '')
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith('gbo_session='))
    ?.slice(12);
  if (!token) return null;
  const user = first<Session>(
    'SELECT s.csrf,s.expires,u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?',
    createHash('sha256').update(token).digest('hex'),
  );
  if (!user || user.expires < Date.now() || !user.active) return null;
  if (
    user.role !== 'admin' &&
    first<{ status: string }>('SELECT status FROM branches WHERE id=?', user.branch_id)?.status !==
      'active'
  )
    return null;
  return user;
}
export function requireSession(request: Request): Session {
  const user = getSession(request);
  if (!user) fail(401, 'Войдите в систему');
  if (
    !['GET', 'HEAD'].includes(request.method) &&
    request.headers.get('x-csrf-token') !== user.csrf
  )
    fail(403, 'Сессия устарела. Обновите страницу');
  return user;
}
export function requireAdmin(user: User) {
  if (user.role !== 'admin') fail(403, 'Действие доступно администратору');
}
export function createSession(user: User) {
  const token = randomBytes(32).toString('hex'),
    csrf = randomBytes(24).toString('hex');
  execute('DELETE FROM sessions WHERE expires<?', Date.now());
  execute(
    'INSERT INTO sessions VALUES(?,?,?,?)',
    createHash('sha256').update(token).digest('hex'),
    user.id,
    csrf,
    Date.now() + 43200000,
  );
  return {
    csrf,
    headers: {
      'Set-Cookie': `gbo_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${process.env.SECURE_COOKIE === '1' ? '; Secure' : ''}`,
    },
  };
}
export function normalizeUsername(value: unknown): string | null {
  const username = text(value, 'Логин', 32).toLowerCase();
  if (!username) return null;
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username))
    fail(
      400,
      'Логин: 3–32 символа, латинские буквы, цифры, точка, дефис или подчёркивание; первый символ — буква или цифра',
    );
  return username;
}
export function credentials(data: Record<string, unknown>) {
  const email = text(data.email, 'Электронная почта', 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Укажите корректную электронную почту');
  const password = text(data.password, 'Пароль', 128, true);
  if (password.length < 10) fail(400, 'Пароль должен содержать не менее 10 символов');
  return {
    email,
    username: normalizeUsername(data.username),
    password,
    name: text(data.name, 'ФИО', 160, true),
  };
}
