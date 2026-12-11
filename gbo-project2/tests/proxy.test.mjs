import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

const project = process.cwd();

let nextProcess;
let nextBase;
let mockServer;
let mockPort;
let logs = '';
const received = [];

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function stop() {
  if (nextProcess && nextProcess.exitCode === null) {
    nextProcess.kill('SIGTERM');
    await once(nextProcess, 'exit');
  }

  if (mockServer?.listening) {
    await new Promise((resolve) => mockServer.close(resolve));
  }
}

test('Next.js proxy передаёт запросы backend без потери методов и заголовков', async (t) => {
  t.after(stop);

  mockServer = createServer((req, res) => {
    received.push({
      method: req.method,
      url: req.url,
      cookie: req.headers.cookie,
      csrf: req.headers['x-csrf-token'],
      origin: req.headers.origin,
    });

    res.setHeader('content-type', 'application/json');

    if (req.url === '/api/bootstrap') {
      res.setHeader('set-cookie', 'gbo_session=proxy-test; HttpOnly; Path=/; SameSite=Strict');
      res.end(JSON.stringify({ needsSetup: false }));
      return;
    }

    if (req.method === 'DELETE' && req.url === '/api/records/record-123') {
      res.end(JSON.stringify({ deleted: true }));
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ detail: 'Not found' }));
  });

  mockPort = await listen(mockServer);

  const portProbe = createServer();
  const nextPort = await listen(portProbe);
  await new Promise((resolve) => portProbe.close(resolve));

  nextBase = `http://127.0.0.1:${nextPort}`;

  nextProcess = spawn(
    process.execPath,
    [
      'node_modules/next/dist/bin/next',
      'start',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(nextPort),
    ],
    {
      cwd: project,
      env: {
        ...process.env,
        GBO_API_URL: `http://127.0.0.1:${mockPort}`,
        NEXT_TELEMETRY_DISABLED: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  nextProcess.stdout.on('data', (chunk) => (logs += chunk));
  nextProcess.stderr.on('data', (chunk) => (logs += chunk));

  let bootstrap;

  for (let attempt = 0; attempt < 120; attempt++) {
    if (nextProcess.exitCode !== null) {
      throw new Error(`Next.js завершился с кодом ${nextProcess.exitCode}:\n${logs}`);
    }

    try {
      bootstrap = await fetch(`${nextBase}/api/bootstrap`);
      if (bootstrap.ok) break;
    } catch {}

    await delay(250);
  }

  assert.ok(bootstrap?.ok, `Next.js не запустился:\n${logs}`);

  const bootstrapBody = await bootstrap.json();
  assert.deepEqual(bootstrapBody, { needsSetup: false });

  assert.ok(
    bootstrap.headers.get('set-cookie')?.includes('gbo_session=proxy-test'),
    'Proxy должен передавать Set-Cookie от backend',
  );

  const page = await fetch(`${nextBase}/login`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /_next\//);

  const deletion = await fetch(`${nextBase}/api/records/record-123`, {
    method: 'DELETE',
    headers: {
      cookie: 'gbo_session=test-session',
      'x-csrf-token': 'test-csrf',
      origin: nextBase,
    },
  });

  assert.equal(deletion.status, 200);
  assert.deepEqual(await deletion.json(), { deleted: true });

  const deleteRequest = received.find(
    (request) => request.method === 'DELETE' && request.url === '/api/records/record-123',
  );

  assert.ok(deleteRequest, 'DELETE должен дойти до backend');
  assert.equal(deleteRequest.cookie, 'gbo_session=test-session');
  assert.equal(deleteRequest.csrf, 'test-csrf');
  assert.equal(deleteRequest.origin, nextBase);
});
