// Runs the API and the Vite dev server together, and stops both when either one dies.
import { spawn } from 'node:child_process';

const API_PORT = process.env.PORT ?? '8080';
const procs = [];
function run(name, cmd, args, env) {
  const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, ...env } });
  p.on('exit', (code) => {
    if (!stopping) {
      console.log(`\n${name} exited (${code}); stopping the other process`);
      stop(code ?? 0);
    }
  });
  procs.push(p);
  return p;
}
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const p of procs) p.kill('SIGTERM');
  setTimeout(() => process.exit(code), 400);
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => stop(0));

// Node 24 runs TypeScript directly; production serves the bundle from dist/server.
run('api', process.execPath, ['server/main.ts'], {
  PORT: API_PORT,
  DATA_DIR: process.env.DATA_DIR ?? './data-store',
  CLIENT_DIR: './dist/client',
  // Development only: any email signs in with this code, so `npm run smoke` works without a
  // mailbox. `server/main.ts` refuses to start with it set in production.
  AUTH_DEV_CODE: process.env.AUTH_DEV_CODE ?? '000000',
  // The account that owns Batumi in a fresh database; `npm run smoke` trains on it.
  OWNER_EMAIL: process.env.OWNER_EMAIL ?? 'owner@example.com',
});
run('vite', 'npx', ['vite', '--port', process.env.VITE_PORT ?? '5173', '--strictPort'], {
  API_ORIGIN: `http://127.0.0.1:${API_PORT}`,
});
