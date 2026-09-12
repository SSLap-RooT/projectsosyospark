import { spawn } from 'node:child_process';
import { loadWebEnv } from '@sosyospark/config';

const env = loadWebEnv(process.env);

const child = spawn(
  'pnpm',
  ['exec', 'next', 'dev', '--hostname', env.WEB_HOST, '--port', String(env.WEB_PORT)],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_APP_ENV: env.NEXT_PUBLIC_APP_ENV,
      API_INTERNAL_URL: env.API_INTERNAL_URL,
    },
  },
);

child.on('exit', (code) => {
  process.exit(code ?? 1);
});
