import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { resolveSession } from '../api/auth.ts';
import { handle } from '../api/index.ts';
import { BOT_UA, type Hosts, landingLang, type Lang, siteOf } from './hosts.ts';
import { scheduleBackup } from './backup.ts';
import { makeMailer } from './mail.ts';
import { openDatabase } from './db.ts';
import { migrate } from './migrate.ts';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const DATA_DIR = resolve(process.env.DATA_DIR ?? './data-store');
const DB_FILE = process.env.DB_FILE ?? join(DATA_DIR, 'lightweight.db');
const CLIENT_DIR = resolve(process.env.CLIENT_DIR ?? './dist/client');
const LANDING_DIR = resolve(process.env.LANDING_DIR ?? './landing');
const MIGRATIONS_DIR = resolve(process.env.MIGRATIONS_DIR ?? './migrations');
const BACKUP_AT = process.env.BACKUP_AT ?? '04:00';
const PRODUCTION = process.env.NODE_ENV === 'production';
const MAIL_TRANSPORT = process.env.MAIL_TRANSPORT ?? 'console';
const SIGNUPS = process.env.SIGNUPS === 'closed' ? 'closed' : 'open';
// Three sites from one process, told apart by the Host header (server/hosts.ts): the app with its
// API, the landing on the bare domain, and the owner's admin.
const HOSTS: Hosts = {
  app: process.env.APP_HOST ?? 'app.lightweight.lol',
  landing: process.env.LANDING_HOST ?? 'lightweight.lol',
  admin: process.env.ADMIN_HOST ?? 'admin.lightweight.lol',
};
// The app's public address: the sign-in email's header image, and the landing's "open the app".
const APP_ORIGIN = (process.env.APP_ORIGIN ?? `https://${HOSTS.app}`).replace(/\/+$/, '');
const SITE_ORIGIN = `https://${HOSTS.landing}`;
// One session for app.* and admin.*: the cookie is set on the bare domain in production. On a
// laptop it stays on the host that set it.
const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN ?? (PRODUCTION ? HOSTS.landing : undefined);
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

/** Resolves a URL path inside a directory, or null if it escapes or is missing. */
function resolveIn(dir: string, pathname: string): string | null {
  const rel = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  const file = join(dir, rel);
  if (!file.startsWith(dir)) return null;
  if (!existsSync(file) || !statSync(file).isFile()) return null;
  return file;
}
const resolveAsset = (pathname: string) => resolveIn(CLIENT_DIR, pathname);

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
console.log(`sites: app ${HOSTS.app} · landing ${HOSTS.landing} · admin ${HOSTS.admin}${COOKIE_DOMAIN ? ` · cookie on ${COOKIE_DOMAIN}` : ''}`);
console.log(`mail: ${MAIL_TRANSPORT}${MAIL_TRANSPORT === 'console' ? ' (codes are printed here, not sent)' : ''} · signups: ${SIGNUPS}`);

// The one account that existed before sign-in did. Claiming it by email is what turns the old
// single-user database into this person's account, with every workout still attached. Only ever
// touches the row while it still holds the placeholder, so restarts and redeploys are no-ops.
const OWNER_EMAIL = process.env.OWNER_EMAIL?.trim().toLowerCase();

/** The landing's pages are templates for the two addresses that differ between a laptop and the server. */
function landingPage(file: string): string {
  return readFileSync(join(LANDING_DIR, file), 'utf8').replaceAll('{{APP}}', APP_ORIGIN).replaceAll('{{SITE}}', SITE_ORIGIN);
}

function sendHtml(res: ServerResponse, status: number, html: string, extra: Record<string, string> = {}) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
    ...extra,
  });
  res.end(html);
}

const langOf = (req: IncomingMessage): Lang => landingLang(req.headers['accept-language'], req.headers.cookie);

/** Every address that is not a page: the landing's 404, in the visitor's language. A stranger on
 *  admin.* gets exactly this too, so it reads as a name with nothing behind it. */
function notFound(req: IncomingMessage, res: ServerResponse) {
  sendHtml(res, 404, landingPage(langOf(req) === 'en' ? 'en/404.html' : '404.html'), { vary: 'Accept-Language, Cookie' });
}

/** The landing: `/` in Russian, `/en/` in English, and `/` sends a visitor whose language is
 *  English on to `/en/` — never a search engine or a link preview, which index what is there. */
function serveLanding(req: IncomingMessage, res: ServerResponse, pathname: string) {
  if (pathname === '/') {
    const bot = BOT_UA.test(req.headers['user-agent'] ?? '');
    if (!bot && langOf(req) === 'en') {
      res.writeHead(302, { location: '/en/', vary: 'Accept-Language, Cookie', 'cache-control': 'no-cache' }).end();
      return;
    }
    sendHtml(res, 200, landingPage('index.html'), { vary: 'Accept-Language, Cookie' });
    return;
  }
  if (pathname === '/en') {
    res.writeHead(301, { location: '/en/' }).end();
    return;
  }
  if (pathname === '/en/') {
    sendHtml(res, 200, landingPage('en/index.html'));
    return;
  }
  // Its own files, never its page templates by name.
  const file = extname(pathname) !== '.html' ? resolveIn(LANDING_DIR, pathname) : null;
  if (file) sendFile(res, file, pathname.startsWith('/fonts/'));
  else notFound(req, res);
}

/** The owner, signed in: the session cookie of the bare domain reaches admin.* (COOKIE_DOMAIN). */
async function isOwner(req: IncomingMessage): Promise<boolean> {
  if (!OWNER_EMAIL || !req.headers.cookie) return false;
  const userId = await resolveSession(db, new Request('http://admin.local/', { headers: { cookie: req.headers.cookie } }));
  if (!userId) return false;
  const row = await db.prepare('SELECT email FROM users WHERE id = ?').bind(userId).first<{ email: string }>();
  return row?.email.toLowerCase() === OWNER_EMAIL;
}

/** Until the panel itself lands (1.17): proof that the door opens for the owner and nobody else. */
const ADMIN_PLACEHOLDER = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Admin · Lightweight</title>
<style>html,body{margin:0;background:#0b0a09;color:#e9e1cd;font:500 13px/1.4 system-ui,sans-serif;letter-spacing:.05em;text-transform:uppercase}main{min-height:100dvh;display:grid;place-content:center;gap:8px;padding:20px;text-align:center}b{font-size:44px;letter-spacing:0;color:#db3325}</style>
</head><body><main><b>ADMIN</b><span>Signed in as the owner. The panel arrives in 1.17.</span></main></body></html>`;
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
      const site = siteOf(req.headers.host, HOSTS);
      // The health check answers on any name: the container probes itself by its address.
      if (site !== 'app' && pathname !== '/api/health') {
        if (req.method !== 'GET' && req.method !== 'HEAD') notFound(req, res);
        else if (site === 'landing') serveLanding(req, res, pathname);
        else if (site === 'admin' && (await isOwner(req))) {
          sendHtml(res, 200, ADMIN_PLACEHOLDER, { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
        } else notFound(req, res);
        return;
      }
      if (pathname.startsWith('/api/')) {
        const clientIp = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.socket.remoteAddress || undefined;
        await sendResponse(res, await handle(await toRequest(req), { DB: db, mail, signups: SIGNUPS, devCode: DEV_CODE, clientIp, origin: APP_ORIGIN, cookieDomain: COOKIE_DOMAIN }));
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
