import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { handle } from '../api/index.ts';
import { scheduleBackup } from './backup.ts';
import { openDatabase } from './db.ts';
import { migrate } from './migrate.ts';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const DATA_DIR = resolve(process.env.DATA_DIR ?? './data-store');
const DB_FILE = process.env.DB_FILE ?? join(DATA_DIR, 'lightweight.db');
const CLIENT_DIR = resolve(process.env.CLIENT_DIR ?? './dist/client');
const MIGRATIONS_DIR = resolve(process.env.MIGRATIONS_DIR ?? './migrations');
const API_TOKEN = process.env.API_TOKEN?.trim() || undefined;
const BACKUP_AT = process.env.BACKUP_AT ?? '04:00';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/** Resolves a URL path inside the client directory, or null if it escapes or is missing. */
function resolveAsset(pathname: string): string | null {
  const rel = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  const file = join(CLIENT_DIR, rel);
  if (!file.startsWith(CLIENT_DIR)) return null;
  if (!existsSync(file) || !statSync(file).isFile()) return null;
  return file;
}

function sendFile(res: ServerResponse, file: string, immutable: boolean) {
  const ext = extname(file).toLowerCase();
  res.writeHead(200, {
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'content-length': statSync(file).size,
    // Hashed build assets never change; the shell and the manifest must not be pinned.
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
  });
  createReadStream(file).pipe(res);
}

/** node:http request → the Web Request the API handler takes. */
async function toRequest(req: IncomingMessage): Promise<Request> {
  const url = `http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === 'string') headers.set(k, v);
    else if (Array.isArray(v)) for (const one of v) headers.append(k, one);
  }
  if (req.method === 'GET' || req.method === 'HEAD') return new Request(url, { method: req.method, headers });
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 1_000_000) throw new Error('request body too large');
    chunks.push(chunk as Buffer);
  }
  return new Request(url, { method: req.method, headers, body: Buffer.concat(chunks) });
}

async function sendResponse(res: ServerResponse, out: Response) {
  const headers: Record<string, string> = {};
  out.headers.forEach((v, k) => {
    headers[k] = v;
  });
  res.writeHead(out.status, headers);
  res.end(out.body ? Buffer.from(await out.arrayBuffer()) : undefined);
}

// The Docker volume arrives ready; a fresh local checkout or a new DATA_DIR does not.
mkdirSync(dirname(DB_FILE), { recursive: true });
const applied = migrate(DB_FILE, MIGRATIONS_DIR);
if (applied.length > 0) console.log(`migrations applied: ${applied.join(', ')}`);
const db = openDatabase(DB_FILE);
if (!API_TOKEN) console.warn('API_TOKEN is not set: the API is open to anyone who can reach this port');

if (BACKUP_AT !== 'off') {
  scheduleBackup(BACKUP_AT, { dbFile: DB_FILE, dir: join(DATA_DIR, 'backups'), keep: Number(process.env.BACKUP_KEEP ?? 14) });
  console.log(`nightly backup at ${BACKUP_AT} → ${join(DATA_DIR, 'backups')}`);
}

const server = createServer((req, res) => {
  void (async () => {
    const started = Date.now();
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    try {
      if (pathname.startsWith('/api/')) {
        await sendResponse(res, await handle(await toRequest(req), { DB: db, API_TOKEN }));
        if (process.env.LOG_REQUESTS) console.log(`${req.method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' }).end('Method not allowed');
        return;
      }
      const asset = resolveAsset(pathname);
      if (asset) {
        sendFile(res, asset, pathname.startsWith('/assets/'));
        return;
      }
      // Every other path is a client route: hand back the shell.
      const shell = join(CLIENT_DIR, 'index.html');
      if (!existsSync(shell)) {
        res.writeHead(500, { 'content-type': 'text/plain' }).end('Client build missing. Run npm run build.');
        return;
      }
      sendFile(res, shell, false);
    } catch (e) {
      console.error(`${req.method} ${pathname} failed`, e);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'server', message: 'Something broke on the server' }));
    }
  })();
});

server.listen(PORT, HOST, () => console.log(`lightweight on http://${HOST}:${PORT}  ·  db ${DB_FILE}`));

// Finish in-flight requests, then close the database cleanly so WAL is checkpointed.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    console.log(`${signal}: shutting down`);
    server.close(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
