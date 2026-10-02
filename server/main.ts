import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { handle } from '../api/index.ts';
import { scheduleBackup } from './backup.ts';
import { makeMailer } from './mail.ts';
import { openDatabase } from './db.ts';
import { migrate } from './migrate.ts';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const DATA_DIR = resolve(process.env.DATA_DIR ?? './data-store');
const DB_FILE = process.env.DB_FILE ?? join(DATA_DIR, 'lightweight.db');
const CLIENT_DIR = resolve(process.env.CLIENT_DIR ?? './dist/client');
const MIGRATIONS_DIR = resolve(process.env.MIGRATIONS_DIR ?? './migrations');
const BACKUP_AT = process.env.BACKUP_AT ?? '04:00';
const PRODUCTION = process.env.NODE_ENV === 'production';
const MAIL_TRANSPORT = process.env.MAIL_TRANSPORT ?? 'console';
const SIGNUPS = process.env.SIGNUPS === 'closed' ? 'closed' : 'open';
// Where the sign-in email points for its header image: it must be reachable from a mail client.
const APP_ORIGIN = (process.env.APP_ORIGIN ?? 'https://lightweight.lol').replace(/\/+$/, '');
const DEV_CODE = process.env.AUTH_DEV_CODE?.trim() || undefined;

// Two ways to ship a server that looks fine and cannot be signed in to safely. Both are
// refusals rather than warnings: a warning in a container log is a warning nobody reads.
if (PRODUCTION && DEV_CODE) {
  throw new Error('AUTH_DEV_CODE is set in production: that is a master key for every account. Refusing to start.');
}
if (PRODUCTION && MAIL_TRANSPORT !== 'resend') {
  throw new Error('MAIL_TRANSPORT must be "resend" in production, or sign-in codes are printed to the log instead of sent. Refusing to start.');
}
if (MAIL_TRANSPORT === 'resend' && !(process.env.MAIL_API_KEY && process.env.MAIL_FROM)) {
  throw new Error('MAIL_TRANSPORT=resend needs MAIL_API_KEY and MAIL_FROM. Refusing to start.');
}
const mail = makeMailer({
  transport: MAIL_TRANSPORT,
  apiKey: process.env.MAIL_API_KEY,
  from: process.env.MAIL_FROM,
  replyTo: process.env.MAIL_REPLY_TO,
});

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
    // The sign-in email loads the face from a mail client, which is another origin; without
    // this, WebKit refuses the font and the code falls back to the system sans.
    ...(ext === '.woff2' ? { 'access-control-allow-origin': '*' } : {}),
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
  // `Headers.forEach` joins repeated headers with ", ", which is valid for most of them and
  // corrupting for Set-Cookie. Those come out separately.
  const cookies = out.headers.getSetCookie();
  const headers: Record<string, string | string[]> = {};
  out.headers.forEach((v, k) => {
    if (k !== 'set-cookie') headers[k] = v;
  });
  if (cookies.length > 0) headers['set-cookie'] = cookies;
  res.writeHead(out.status, headers);
  res.end(out.body ? Buffer.from(await out.arrayBuffer()) : undefined);
}

// The Docker volume arrives ready; a fresh local checkout or a new DATA_DIR does not.
mkdirSync(dirname(DB_FILE), { recursive: true });
const applied = migrate(DB_FILE, MIGRATIONS_DIR);
if (applied.length > 0) console.log(`migrations applied: ${applied.join(', ')}`);
const db = openDatabase(DB_FILE);
console.log(`mail: ${MAIL_TRANSPORT}${MAIL_TRANSPORT === 'console' ? ' (codes are printed here, not sent)' : ''} · signups: ${SIGNUPS}`);

// The one account that existed before sign-in did. Claiming it by email is what turns the old
// single-user database into this person's account, with every workout still attached. Only ever
// touches the row while it still holds the placeholder, so restarts and redeploys are no-ops.
const OWNER_EMAIL = process.env.OWNER_EMAIL?.trim().toLowerCase();
if (OWNER_EMAIL) {
  const r = db.prepare("UPDATE users SET email = ? WHERE id = 'u1' AND email = 'owner@localhost'").bind(OWNER_EMAIL);
  void r.run().then(({ changes }) => changes && console.log(`owner account claimed by ${OWNER_EMAIL}`));
}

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
        const clientIp = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.socket.remoteAddress || undefined;
        await sendResponse(res, await handle(await toRequest(req), { DB: db, mail, signups: SIGNUPS, devCode: DEV_CODE, clientIp, origin: APP_ORIGIN }));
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
