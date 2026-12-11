import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
const command = process.argv.includes('--dev') ? 'dev' : 'start';
const child = spawn(
  process.execPath,
  [
    resolve('node_modules/next/dist/bin/next'),
    command,
    '--hostname',
    process.env.HOST || '127.0.0.1',
    '--port',
    process.env.PORT || '3080',
  ],
  { stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } },
);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 0));
