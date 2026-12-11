import { zipSync, strToU8 } from 'fflate';
import { DatabaseSync } from 'node:sqlite';
import { scryptSync } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { request as requestHttp } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

const project = resolve(import.meta.dirname, '..');
const dataDir = mkdtempSync(join(tmpdir(), 'gbo-test-'));
let child, base;
async function start(allowInitialSetup = '0', hostname = '127.0.0.1') {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  base = `http://127.0.0.1:${port}`;
  child = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '--hostname', hostname, '--port', String(port)],
    {
      cwd: project,
      env: {
        ...process.env,
        DATA_DIR: dataDir,
        NEXT_TELEMETRY_DISABLED: '1',
        ALLOW_INITIAL_SETUP: allowInitialSetup,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  let logs = '';
  child.stderr.on('data', (c) => (logs += c));
  child.stdout.on('data', (c) => (logs += c));
  for (let tries = 0; tries < 120; tries++) {
    if (child.exitCode !== null) throw new Error(`Exited ${child.exitCode}: ${logs}`);
    try {
      if ((await fetch(base + '/api/bootstrap')).ok) return;
    } catch {}
    await delay(250);
  }
  await stop();
  throw new Error('Startup timed out: ' + logs);
}
async function stop() {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await once(child, 'exit');
  }
}
function client() {
  let cookie = '',
    csrf = '';
  return async (path, method = 'GET', body, expect = 200, extra = {}) => {
    const headers = { cookie, origin: base };
    if (csrf) headers['x-csrf-token'] = csrf;
    Object.assign(headers, extra);
    if (body && !(body instanceof FormData)) headers['content-type'] = 'application/json';
    const res = await fetch(base + path, {
      method,
      headers,
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    const content = await res.text();
    let result;
    try {
      result = JSON.parse(content);
    } catch {
      result = content;
    }
    assert.equal(res.status, expect, `${method} ${path}: ${content}`);
    if (result.csrf) csrf = result.csrf;
    return result;
  };
}
// Node fetch rewrites Host, so use HTTP directly to verify non-local host rejection.
async function nonLocalRequest(path, payload) {
  const response = await new Promise((resolve, reject) => {
    const request = requestHttp(
      base + path,
      {
        method: payload ? 'POST' : 'GET',
        headers: {
          host: 'example.test',
          origin: 'http://example.test',
          'content-type': 'application/json',
        },
      },
      resolve,
    );
    request.on('error', reject);
    request.end(payload ? JSON.stringify(payload) : undefined);
  });
  const chunks = [];
  for await (const chunk of response) chunks.push(chunk);
  return { status: response.statusCode, body: JSON.parse(Buffer.concat(chunks).toString()) };
}
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9i8AAAAASUVORK5CYII=',
  'base64',
);
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF');
test('Локальный реестр: хранение, мониторинг, доступ и восстановление после перезапуска', async (t) => {
  t.after(async () => {
    await stop();
    rmSync(dataDir, { recursive: true, force: true });
  });
  await t.test('Старая база обновляется без потери аккаунта и пароля', async () => {
    const legacy = new DatabaseSync(join(dataDir, 'registry.sqlite'));
    legacy.exec(`CREATE TABLE users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','member')), branch_id TEXT,
      active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    ); PRAGMA user_version=1;`);
    const salt = '0123456789abcdef0123456789abcdef';
    const password = 'LegacyPassword123';
    const hash = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
    legacy
      .prepare('INSERT INTO users(id,email,name,password,role,created_at) VALUES(?,?,?,?,?,?)')
      .run(
        'legacy-admin',
        'legacy@example.test',
        'Старый администратор',
        hash,
        'admin',
        new Date().toISOString(),
      );
    legacy.close();
    await start();
    const old = client();
    const login = await old('/api/login', 'POST', { email: 'legacy@example.test', password });
    assert.equal(login.user.username, null);
    await old('/api/users/legacy-admin', 'PATCH', { username: 'Legacy.Admin' });
    const fresh = client();
    assert.equal(
      (await fresh('/api/login', 'POST', { identifier: 'LEGACY.ADMIN', password })).user.id,
      'legacy-admin',
    );
    await stop();
    const migrated = new DatabaseSync(join(dataDir, 'registry.sqlite'));
    assert.equal(migrated.prepare('PRAGMA user_version').get().user_version, 2);
    assert.equal(
      migrated.prepare('SELECT password FROM users WHERE id=?').get('legacy-admin').password,
      hash,
    );
    migrated.exec('DELETE FROM sessions; DELETE FROM users; DELETE FROM audit;');
    migrated.close();
  });
  await start();
  const admin = client(),
    member = client(),
    outsider = client(),
    guest = client(),
    secondAdmin = client();
  let b1, b2, room, equipment, file, report, secondAdminId;
  await t.test(
    'На пустой базе самостоятельная регистрация и первичная настройка закрыты по умолчанию',
    async () => {
      assert.equal((await guest('/api/bootstrap')).needsSetup, false);
      const payload = {
        name: 'Нежелательная регистрация',
        email: 'uninvited@example.test',
        password: 'StrongUninvited123',
        branch: { name: 'Чужая точка', city: 'Город', address: 'Адрес' },
      };
      await guest('/api/register', 'POST', payload, 403);
      await guest('/api/setup', 'POST', payload, 403);
      await guest('/api/users', 'POST', payload, 401);
      await guest('/api/login', 'POST', payload, 401);
      await stop();
      await start('1', '0.0.0.0');
    },
  );
  await t.test('Первичная настройка и закрытые API', async () => {
    const remoteBootstrap = await nonLocalRequest('/api/bootstrap');
    assert.equal(remoteBootstrap.status, 200);
    assert.equal(remoteBootstrap.body.needsSetup, false);
    const remoteSetup = await nonLocalRequest('/api/setup', {
      name: 'Недопустимый адрес',
      email: 'remote@example.test',
      password: 'SafeTestPass123',
    });
    assert.equal(remoteSetup.status, 403);
    assert.equal((await guest('/api/bootstrap')).needsSetup, true);
    await guest('/api/state', 'GET', null, 401);
    await admin(
      '/api/setup',
      'POST',
      { name: 'Администратор', email: 'admin@example.test', password: 'SafeTestPass123' },
      201,
    );
    await guest(
      '/api/setup',
      'POST',
      { name: 'Второй', email: 'second@example.test', password: 'SafeTestPass123' },
      409,
    );
    const secondAdminData = {
      name: 'Второй администратор',
      email: 'second-admin@example.test',
      password: 'SecondAdminPass123',
      role: 'admin',
    };
    secondAdminId = (await admin('/api/users', 'POST', secondAdminData, 201)).id;
    const signedIn = await secondAdmin('/api/login', 'POST', {
      email: secondAdminData.email,
      password: secondAdminData.password,
    });
    assert.equal(signedIn.user.role, 'admin');
    assert.equal(signedIn.user.branch_id, null);
    const emptyState = await secondAdmin('/api/state');
    assert.equal(emptyState.branches.length, 0);
    assert.equal(emptyState.users.length, 2);
    b1 = (
      await admin(
        '/api/branches',
        'POST',
        { name: 'Точка Алматы', city: 'Алматы', address: 'Пост 1' },
        201,
      )
    ).id;
    room = (
      await admin(
        '/api/records',
        'POST',
        {
          branch_id: b1,
          type: 'room',
          name: 'Зал испытаний',
          data: { area: '50', purpose: 'Испытания' },
        },
        201,
      )
    ).id;
    equipment = (
      await admin(
        '/api/records',
        'POST',
        {
          branch_id: b1,
          type: 'equipment',
          name: 'Манометр',
          data: {
            kind: 'measurement',
            inventory: 'СИ-001',
            status: 'active',
            room_id: room,
            verification_due: '2027-12-01',
          },
        },
        201,
      )
    ).id;
    await admin(
      '/api/records',
      'POST',
      {
        branch_id: b1,
        type: 'equipment',
        name: 'Дубликат',
        data: { kind: 'measurement', inventory: 'СИ-001', status: 'active' },
      },
      409,
    );
    await admin(
      '/api/records',
      'POST',
      {
        branch_id: b1,
        type: 'personnel',
        name: 'Иванов Иван',
        data: { position: 'Инспектор', training: 'Испытания ГБО', training_due: '2027-05-01' },
      },
      201,
    );
  });
  await t.test('Пользователей создаёт только администратор, точки изолированы', async () => {
    const before = await admin('/api/state');
    const publicRegistration = {
      name: 'Посторонний',
      email: 'public@example.test',
      password: 'StrongPublic123',
      branch: { name: 'Нежелательная точка', city: 'Город', address: 'Адрес' },
    };
    await guest('/api/register', 'POST', publicRegistration, 403);
    await admin('/api/register', 'POST', publicRegistration, 403);
    const denied = await admin('/api/state');
    assert.deepEqual(denied.users, before.users);
    assert.deepEqual(denied.branches, before.branches);
    b2 = (
      await admin(
        '/api/branches',
        'POST',
        { name: 'Точка Астана', city: 'Астана', address: 'Пост 2' },
        201,
      )
    ).id;
    const userData = {
      name: 'Ответственный',
      email: 'point@example.test',
      password: 'StrongPoint123',
      branch_id: b2,
    };
    await guest('/api/users', 'POST', userData, 401);
    const userId = (await admin('/api/users', 'POST', userData, 201)).id;
    const created = (await admin('/api/state')).users.find((u) => u.id === userId);
    assert.equal(created.role, 'member');
    assert.equal(created.branch_id, b2);
    await member('/api/login', 'POST', { email: userData.email, password: userData.password });
    const beforeDeniedActions = await admin('/api/state');
    await member('/api/register', 'POST', publicRegistration, 403);
    await member(
      '/api/users',
      'POST',
      { ...userData, email: 'forbidden@example.test', role: 'admin' },
      403,
    );
    await member(
      `/api/users/${userId}`,
      'PATCH',
      { active: false, password: 'Unauthorized123' },
      403,
    );
    await member('/api/setup', 'POST', publicRegistration, 409);
    await admin('/api/users', 'POST', userData, 409);
    const afterDeniedActions = await admin('/api/state');
    assert.deepEqual(afterDeniedActions.users, beforeDeniedActions.users);
    assert.deepEqual(afterDeniedActions.branches, beforeDeniedActions.branches);
    assert.deepEqual(afterDeniedActions.audit, beforeDeniedActions.audit);
    const s = await member('/api/state');
    assert.equal(s.branches.length, 1);
    assert.equal(s.records.length, 0);
    assert.equal(s.users.length, 0);
    await member(`/api/records/${equipment}`, 'PATCH', { name: 'Изменено', data: {} }, 403);
    await member(
      '/api/records',
      'POST',
      { branch_id: b1, type: 'room', name: 'Чужая запись', data: {} },
      403,
    );
    await member('/api/branches', 'POST', { name: 'Нет', city: 'Город', address: 'Адрес' }, 403);
  });
  await t.test(
    'Новый администратор видит все точки и создаёт пользователей; повышение прав защищено',
    async () => {
      const before = await admin('/api/state');
      const view = await secondAdmin('/api/state');
      assert.deepEqual(view.branches, before.branches);
      assert.deepEqual(view.records, before.records);
      assert.ok(view.branches.some((b) => b.id === b1));
      assert.ok(view.branches.some((b) => b.id === b2));
      assert.ok(
        view.users.some(
          (u) => u.id === secondAdminId && u.role === 'admin' && u.branch_id === null,
        ),
      );
      assert.ok(
        view.audit.some((a) => a.description === 'Создан администратор: Второй администратор'),
      );
      const newUser = {
        name: 'Создан новым администратором',
        email: 'managed@example.test',
        password: 'ManagedUserPass123',
        role: 'member',
        branch_id: b1,
      };
      const managedId = (await secondAdmin('/api/users', 'POST', newUser, 201)).id;
      const managed = (await admin('/api/state')).users.find((u) => u.id === managedId);
      assert.equal(managed.role, 'member');
      assert.equal(managed.branch_id, b1);
      const thirdAdmin = {
        name: 'Третий администратор',
        email: 'third-admin@example.test',
        password: 'ThirdAdminPass123',
        role: 'admin',
        branch_id: 'irrelevant-branch',
      };
      const deniedBefore = await admin('/api/state');
      await guest('/api/users', 'POST', thirdAdmin, 401);
      await member('/api/users', 'POST', thirdAdmin, 403);
      await secondAdmin('/api/users', 'POST', thirdAdmin, 403, { 'x-csrf-token': 'wrong' });
      await admin('/api/users', 'POST', { ...thirdAdmin, role: 'superadmin' }, 400);
      await admin(
        '/api/users',
        'POST',
        { ...newUser, email: 'no-branch@example.test', branch_id: undefined },
        400,
      );
      await admin(
        '/api/users',
        'POST',
        { ...newUser, email: 'bad-role@example.test', role: null },
        400,
      );
      const deniedAfter = await admin('/api/state');
      assert.deepEqual(deniedAfter.users, deniedBefore.users);
      assert.deepEqual(deniedAfter.audit, deniedBefore.audit);
      const thirdId = (await secondAdmin('/api/users', 'POST', thirdAdmin, 201)).id;
      const third = (await admin('/api/state')).users.find((u) => u.id === thirdId);
      assert.equal(third.role, 'admin');
      assert.equal(third.branch_id, null);
    },
  );
  await t.test('Логин или почта: уникальность, роли, смена логина и блокировка', async () => {
    const payload = {
      name: 'Тест логина',
      email: 'login-user@example.test',
      username: 'Point.Login',
      password: 'LoginUserPass123',
      branch_id: b1,
      role: 'member',
    };
    const id = (await admin('/api/users', 'POST', payload, 201)).id;
    const loginClient = client();
    for (const identifier of [
      'point.login',
      'POINT.LOGIN',
      ' point.login ',
      payload.email,
      payload.email.toUpperCase(),
    ]) {
      const result = await loginClient('/api/login', 'POST', {
        identifier,
        password: payload.password,
      });
      assert.equal(result.user.id, id);
      assert.equal(result.user.username, 'point.login');
      assert.equal(result.user.password, undefined);
    }
    await guest(
      '/api/login',
      'POST',
      { identifier: 'point.login', password: 'WrongPassword123' },
      401,
    );
    await guest(
      '/api/login',
      'POST',
      { identifier: 'does-not-exist', password: payload.password },
      401,
    );
    await admin(
      '/api/users',
      'POST',
      { ...payload, email: 'duplicate-login@example.test', username: 'POINT.LOGIN' },
      409,
    );
    for (const username of [
      'ab',
      'bad name',
      'name@example.test',
      '.leading',
      'язык',
      'a'.repeat(33),
    ]) {
      await admin(
        '/api/users',
        'POST',
        { ...payload, email: 'invalid-login@example.test', username },
        400,
      );
    }
    await member(`/api/users/${id}`, 'PATCH', { username: 'forbidden' }, 403);
    await guest(`/api/users/${id}`, 'PATCH', { username: 'forbidden' }, 401);
    await admin(`/api/users/${id}`, 'PATCH', { username: 'forbidden' }, 403, {
      'x-csrf-token': 'wrong',
    });
    await admin(`/api/users/${secondAdminId}`, 'PATCH', { username: 'Second.Admin' });
    await secondAdmin('/api/login', 'POST', {
      identifier: 'second.admin',
      password: 'SecondAdminPass123',
    });
    await admin(`/api/users/${secondAdminId}`, 'PATCH', { username: 'point.login' }, 409);
    await admin(
      `/api/users/${secondAdminId}`,
      'PATCH',
      { username: 'backdoor', active: false },
      400,
    );
    await admin(`/api/users/${secondAdminId}`, 'PATCH', { password: 'MustNotChange123' }, 400);
    await admin(`/api/users/${id}`, 'PATCH', { username: 'renamed.login' });
    await guest(
      '/api/login',
      'POST',
      { identifier: 'point.login', password: payload.password },
      401,
    );
    await loginClient('/api/login', 'POST', {
      identifier: 'renamed.login',
      password: payload.password,
    });
    await admin(`/api/users/${id}`, 'PATCH', { active: false });
    await loginClient('/api/state', 'GET', null, 401);
    await guest(
      '/api/login',
      'POST',
      { identifier: 'renamed.login', password: payload.password },
      403,
    );
    await admin(`/api/users/${id}`, 'PATCH', { active: true });
    await admin(`/api/users/${id}`, 'PATCH', { username: '' });
    await guest(
      '/api/login',
      'POST',
      { identifier: 'renamed.login', password: payload.password },
      401,
    );
    await loginClient('/api/login', 'POST', {
      identifier: payload.email,
      password: payload.password,
    });
    assert.equal((await admin('/api/state')).users.find((u) => u.id === id).username, null);
  });
  await t.test('PDF, фотографии и запрет чужих файлов', async () => {
    const form = new FormData();
    form.set('owner_type', 'record');
    form.set('owner_id', equipment);
    form.set('category', 'passport');
    form.append('files', new Blob([pdf], { type: 'application/pdf' }), 'Паспорт.pdf');
    await admin('/api/files', 'POST', form, 201);
    file = (await admin('/api/state')).files[0];
    assert.match(await admin(`/files/${file.id}`), /^%PDF-/);
    await member(`/files/${file.id}`, 'GET', null, 403);
    await guest(`/files/${file.id}`, 'GET', null, 401);
    const fake = new FormData();
    fake.set('owner_type', 'record');
    fake.set('owner_id', equipment);
    fake.set('category', 'photo');
    fake.append('files', new Blob(['<script>bad</script>'], { type: 'image/png' }), 'fake.png');
    await admin('/api/files', 'POST', fake, 400);
    assert.equal(readdirSync(join(dataDir, 'uploads')).length, 1);
  });
  await t.test('Мониторинг требует фотографию и хранит только один отчёт в месяц', async () => {
    const period = new Date().toISOString().slice(0, 7);
    const d = {
      equipment_id: equipment,
      room_id: room,
      period,
      location: 'Стенд № 2 у окна',
      condition: 'good',
      notes: 'Проверено',
    };
    const empty = new FormData();
    empty.set('data', JSON.stringify(d));
    await admin('/api/monitoring', 'POST', empty, 400);
    const form = () => {
      const f = new FormData();
      f.set('data', JSON.stringify(d));
      f.append('photos', new Blob([png], { type: 'image/png' }), 'Место установки.png');
      return f;
    };
    report = (await admin('/api/monitoring', 'POST', form(), 201)).id;
    await admin('/api/monitoring', 'POST', form(), 409);
    const s = await admin('/api/state');
    assert.equal(s.monitoring.length, 1);
    assert.equal(s.files.filter((f) => f.owner_id === report).length, 1);
    assert.equal(s.records.find((r) => r.id === equipment).data.location, d.location);
    await admin(
      `/api/records/${room}`,
      'PATCH',
      { name: 'Зал испытаний', archived: true, data: { area: '50' } },
      409,
    );
  });
  await t.test('CSRF, чужие помещения, закрытие доступа и календарные даты', async () => {
    await admin('/api/branches', 'POST', { name: 'Нет', city: 'Нет', address: 'Нет' }, 403, {
      origin: 'https://evil.example',
    });
    await admin('/api/branches', 'POST', { name: 'Нет', city: 'Нет', address: 'Нет' }, 403, {
      'x-csrf-token': 'wrong',
    });
    const r2 = (
      await member(
        '/api/records',
        'POST',
        { branch_id: b2, type: 'room', name: 'Чужое помещение', data: {} },
        201,
      )
    ).id;
    await admin(
      '/api/records',
      'POST',
      {
        branch_id: b1,
        type: 'equipment',
        name: 'Неверная связь',
        data: { kind: 'testing', inventory: 'ИО-001', status: 'active', room_id: r2 },
      },
      400,
    );
    await admin(
      '/api/records',
      'POST',
      {
        branch_id: b1,
        type: 'equipment',
        name: 'Неверная дата',
        data: {
          kind: 'testing',
          inventory: 'ИО-002',
          status: 'active',
          verification_due: '2026-02-30',
        },
      },
      400,
    );
    await admin(`/api/branches/${b2}`, 'PATCH', { status: 'rejected' });
    await member('/api/state', 'GET', null, 401);
  });
  await t.test('Страницы Next.js доступны по прямым ссылкам', async () => {
    for (const route of [
      '/login',
      '/dashboard',
      '/equipment',
      '/personnel',
      '/rooms',
      '/documents',
      '/monitoring',
      '/branches',
      '/access',
      `/records/${equipment}`,
    ]) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200, route);
      assert.match(await response.text(), /_next\//);
    }
  });
  await t.test('Ранний отчёт не меняет актуальное размещение', async () => {
    const f = new FormData();
    f.set(
      'data',
      JSON.stringify({
        equipment_id: equipment,
        room_id: room,
        period: '2000-01',
        location: 'Старое место',
        condition: 'attention',
        notes: 'Архивный отчёт',
      }),
    );
    f.append('photos', new Blob([png], { type: 'image/png' }), 'old.png');
    await admin('/api/monitoring', 'POST', f, 201);
    const s = await admin('/api/state');
    assert.equal(s.records.find((r) => r.id === equipment).data.location, 'Стенд № 2 у окна');
  });
  await t.test('Перезапуск сохраняет данные и загруженные файлы', async () => {
    await stop();
    await start();
    await outsider('/api/login', 'POST', {
      email: 'admin@example.test',
      password: 'SafeTestPass123',
    });
    const s = await outsider('/api/state');
    assert.equal(s.records.filter((r) => r.type === 'equipment').length, 1);
    assert.ok(s.monitoring.some((m) => m.id === report));
    const restoredAdmin = s.users.find((u) => u.id === secondAdminId);
    assert.equal(restoredAdmin.role, 'admin');
    assert.equal(restoredAdmin.branch_id, null);
    await secondAdmin('/api/login', 'POST', {
      email: 'second-admin@example.test',
      password: 'SecondAdminPass123',
    });
    assert.equal((await secondAdmin('/api/state')).branches.length, 2);
    assert.match(await outsider(`/files/${file.id}`), /^%PDF-/);
    assert.equal(s.files.length, 3);
    assert.ok(existsSync(join(dataDir, 'registry.sqlite')));
    assert.ok(
      !readFileSync(join(dataDir, 'registry.sqlite')).includes(Buffer.from('SafeTestPass123')),
    );
  });
  await t.test(
    'Договоры PDF и Word: создание, дополнение, формат, изоляция и атомарность',
    async () => {
      const docx = zipSync({
        '[Content_Types].xml': strToU8(
          '<Types><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        ),
        'word/document.xml': strToU8(
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Договор</w:t></w:r></w:p></w:body></w:document>',
        ),
      });
      const doc = Buffer.alloc(512);
      Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(doc);
      doc.writeUInt16LE(0xfffe, 28);
      doc.writeUInt16LE(9, 30);
      Buffer.from('WordDocument\0', 'utf16le').copy(doc, 128);
      const payload = {
        type: 'room',
        branch_id: b1,
        name: 'Помещение с договором',
        data: { area: '25', contract_due: '2027-12-31' },
      };
      const multipart = (data, files) => {
        const f = new FormData();
        f.set('data', JSON.stringify(data));
        for (const [name, bytes] of files) f.append('contracts', new Blob([bytes]), name);
        return f;
      };
      const id = (
        await outsider(
          '/api/records',
          'POST',
          multipart(payload, [
            ['Договор.pdf', pdf],
            ['Договор.docx', docx],
          ]),
          201,
        )
      ).id;
      let state = await outsider('/api/state');
      let contracts = state.files.filter((f) => f.owner_id === id);
      assert.equal(contracts.length, 2);
      assert.ok(
        contracts.every(
          (f) => f.category === 'contract' && f.expires === '2027-12-31' && f.branch_id === b1,
        ),
      );
      assert.equal(state.records.find((r) => r.id === id).data.contract_due, '2027-12-31');
      await outsider(
        '/api/records/' + id,
        'PATCH',
        multipart(payload, [['Старый договор.doc', doc]]),
      );
      const before = await outsider('/api/state');
      const diskBefore = readdirSync(join(dataDir, 'uploads')).sort();
      for (const [filename, bytes] of [
        ['bad.docx', Buffer.from('not word')],
        ['image.pdf', png],
        ['archive.docx', zipSync({ 'anything.txt': strToU8('not word') })],
        ['bad.doc', Buffer.alloc(512)],
        ['large.docx', zipSync({ 'word/document.xml': new Uint8Array(6 * 1024 * 1024) })],
      ]) {
        await outsider(
          '/api/records',
          'POST',
          multipart({ ...payload, name: 'Не должна появиться' }, [[filename, bytes]]),
          400,
        );
        await outsider(
          '/api/records/' + id,
          'PATCH',
          multipart({ ...payload, name: 'Не должно измениться' }, [
            ['ok.pdf', pdf],
            [filename, bytes],
          ]),
          400,
        );
      }
      await outsider(
        '/api/records/' + id,
        'PATCH',
        multipart(payload, [['big.pdf', Buffer.alloc(10 * 1024 * 1024 + 1)]]),
        413,
      );
      await outsider(
        '/api/records/' + id,
        'PATCH',
        multipart(
          payload,
          Array.from({ length: 11 }, (_, i) => [i + '.pdf', pdf]),
        ),
        400,
      );
      await guest('/api/records/' + id, 'PATCH', multipart(payload, [['ok.pdf', pdf]]), 401);
      await outsider('/api/records/' + id, 'PATCH', multipart(payload, [['ok.pdf', pdf]]), 403, {
        'x-csrf-token': 'wrong',
      });
      const after = await outsider('/api/state');
      assert.deepEqual(after.records, before.records);
      assert.deepEqual(after.files, before.files);
      assert.deepEqual(readdirSync(join(dataDir, 'uploads')).sort(), diskBefore);
      const form = new FormData();
      form.set('owner_type', 'record');
      form.set('owner_id', id);
      form.set('category', 'contract');
      form.set('expires', '2027-12-31');
      form.append('files', new Blob([docx]), 'Дополнение.docx');
      await outsider('/api/files', 'POST', form, 201);
      const passport = new FormData();
      passport.set('owner_type', 'record');
      passport.set('owner_id', equipment);
      passport.set('category', 'passport');
      passport.append('files', new Blob([docx]), 'Wrong.docx');
      await outsider('/api/files', 'POST', passport, 400);
      const login = await fetch(base + '/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: base },
        body: JSON.stringify({ email: 'admin@example.test', password: 'SafeTestPass123' }),
      });
      assert.equal(login.status, 200);
      const cookie = login.headers.get('set-cookie').split(';')[0];
      contracts = (await outsider('/api/state')).files.filter((f) => f.owner_id === id);
      assert.equal(contracts.length, 4);
      const word = contracts.find((f) => f.name === 'Договор.docx');
      const response = await fetch(base + '/files/' + word.id, { headers: { cookie } });
      assert.equal(
        response.headers.get('content-type'),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      );
      assert.match(response.headers.get('content-disposition'), /^attachment/);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(docx));
      await guest('/files/' + word.id, 'GET', null, 401);
      // A member of another branch cannot attach or read a contract.
      const other = client();
      await outsider('/api/branches/' + b2, 'PATCH', {
        name: 'Другая точка',
        city: 'Город',
        address: 'Адрес',
        status: 'active',
      });
      await outsider(
        '/api/users',
        'POST',
        {
          name: 'Проверка доступа',
          email: 'contract-member@example.test',
          password: 'ContractMember123',
          role: 'member',
          branch_id: b2,
        },
        201,
      );
      await other('/api/login', 'POST', {
        email: 'contract-member@example.test',
        password: 'ContractMember123',
      });
      await other('/files/' + word.id, 'GET', null, 403);
      await other('/api/records/' + id, 'PATCH', multipart(payload, [['other.pdf', pdf]]), 403);
      await other('/api/files', 'POST', form, 403);
    },
  );
});
