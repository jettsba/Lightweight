import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { resolveSession } from '../api/auth.ts';
import { COOKIE, hashToken, readCookie } from './auth.ts';
import { type Env, handle } from '../api/index.ts';
import { sharedPlan } from '../api/plans.ts';
import { BOT_UA, type Hosts, landingLang, type Lang, siteOf } from './hosts.ts';
import { ogRenderer } from './og.ts';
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
// The admin's own build (vite.admin.config.ts), served on admin.* to the owner and nobody else.
const ADMIN_DIR = resolve(process.env.ADMIN_DIR ?? './dist/admin');
// The glyph atlases link previews are set in (server/og.ts).
const og = ogRenderer(resolve(process.env.OG_FONT_DIR ?? './server/og-font'));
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
  '.xml': 'application/xml; charset=utf-8',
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

const clientIpOf = (req: IncomingMessage) =>
  (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.socket.remoteAddress || undefined;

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
  // Its other pages are folders with an index (/privacy/, /en/privacy/), linked with the slash.
  if (/^\/(en\/)?[a-z-]+\/?$/.test(pathname)) {
    const dir = pathname.replace(/\/?$/, '/');
    const page = resolveIn(LANDING_DIR, `${dir}index.html`);
    if (page) {
      if (dir !== pathname) res.writeHead(301, { location: dir }).end();
      else sendHtml(res, 200, landingPage(`${dir.slice(1)}index.html`));
      return;
    }
  }
  const pic = /^\/og\/landing-(ru|en)\.png$/.exec(pathname);
  if (pic) {
    sendPng(res, og.landing(pic[1] as Lang, HOSTS.landing));
    return;
  }
  // Its own files, never its page templates by name.
  const file = extname(pathname) !== '.html' ? resolveIn(LANDING_DIR, pathname) : null;
  if (file) sendFile(res, file, pathname.startsWith('/fonts/'));
  else notFound(req, res);
}

function sendPng(res: ServerResponse, png: Buffer) {
  res.writeHead(200, { 'content-type': 'image/png', 'content-length': png.length, 'cache-control': 'public, max-age=86400' });
  res.end(png);
}

const SHELL_TEXT = {
  ru: { title: 'Lightweight! — дневник силовых тренировок', desc: 'План, подходы в одно касание и подсказка, когда пора повышать вес.', plan: 'план тренировок в Lightweight!' },
  en: { title: 'Lightweight! — a strength training log', desc: 'Your plan, a set in one tap, and a nudge when it is time to add weight.', plan: 'a training plan on Lightweight!' },
};
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** A public plan by its code, or null: private and unknown codes look the same, as in the API. */
async function planOf(code: string) {
  try {
    return (await sharedPlan(db, code)).doc;
  } catch {
    return null;
  }
}

/** The app's page with its link preview filled in: a shared plan's own name and picture at /p/<code>. */
async function shell(req: IncomingMessage, pathname: string): Promise<string> {
  const html = readFileSync(join(CLIENT_DIR, 'index.html'), 'utf8');
  const lang = langOf(req);
  const t = SHELL_TEXT[lang];
  let title = t.title;
  let desc = t.desc;
  let image = `${APP_ORIGIN}/og/app-${lang}.png`;
  const code = /^\/p\/(\d{7})\/?$/.exec(pathname)?.[1];
  const plan = code ? await planOf(code) : null;
  if (code && plan) {
    title = `${plan.name} — ${t.plan}`;
    desc = (plan.description || plan.days.map((d) => d.title).filter(Boolean).join(' · ')).slice(0, 200);
    image = `${APP_ORIGIN}/og/p/${code}.png`;
  }
  return html
    .replaceAll('{{OG_TITLE}}', attr(title))
    .replaceAll('{{OG_DESC}}', attr(desc))
    .replaceAll('{{OG_URL}}', attr(`${APP_ORIGIN}${pathname}`))
    .replaceAll('{{OG_IMAGE}}', attr(image));
}

/** The app's own previews: the generic one, and a shared plan's. */
async function serveAppOg(res: ServerResponse, pathname: string): Promise<boolean> {
  const app = /^\/og\/app-(ru|en)\.png$/.exec(pathname);
  if (app) {
    sendPng(res, og.landing(app[1] as Lang, HOSTS.app));
    return true;
  }
  const code = /^\/og\/p\/(\d{7})\.png$/.exec(pathname)?.[1];
  if (!code) return false;
  const plan = await planOf(code);
  if (!plan) sendPng(res, og.landing('en', HOSTS.app));
  else
    sendPng(
      res,
      og.plan({
        name: plan.name,
        days: plan.days.length,
        exercises: plan.days.reduce((n, d) => n + d.items.length, 0),
        url: `${HOSTS.app}/p/${code}`,
      }),
    );
  return true;
}

/** The owner, signed in: the session cookie of the bare domain reaches admin.* (COOKIE_DOMAIN). */
async function isOwner(req: IncomingMessage): Promise<boolean> {
  if (!OWNER_EMAIL || !req.headers.cookie) return false;
  const userId = await resolveSession(db, new Request('http://admin.local/', { headers: { cookie: req.headers.cookie } }));
  if (!userId) return false;
  const row = await db.prepare('SELECT email FROM users WHERE id = ?').bind(userId).first<{ email: string }>();
  return row?.email.toLowerCase() === OWNER_EMAIL;
}

/** The owner on admin.*: the admin's API, its files, and its page for every other path. */
async function serveAdmin(req: IncomingMessage, res: ServerResponse, pathname: string) {
  if (pathname.startsWith('/api/admin/')) {
    await sendResponse(res, await handle(await toRequest(req), apiEnv(req)));
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    notFound(req, res);
    return;
  }
  const asset = pathname.startsWith('/assets/') ? resolveIn(ADMIN_DIR, pathname) : null;
  if (asset) {
    sendFile(res, asset, true);
    return;
  }
  const page = join(ADMIN_DIR, 'admin.html');
  if (!existsSync(page)) {
    res.writeHead(500, { 'content-type': 'text/plain' }).end('Admin build missing. Run npm run build.');
    return;
  }
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex',
    'x-content-type-options': 'nosniff',
  });
  createReadStream(page).pipe(res);
}

// ---- the landing's visitor count, without cookies (migrations/0011_admin.sql)

/** Today's salt, made on the day's first visit; every earlier one is deleted then. */
async function todaysSalt(day: string): Promise<string> {
  const row = await db.prepare('SELECT salt FROM landing_salt WHERE day = ?').bind(day).first<{ salt: string }>();
  if (row) return row.salt;
  const salt = randomBytes(16).toString('hex');
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO landing_salt (day, salt) VALUES (?, ?)').bind(day, salt),
    db.prepare('DELETE FROM landing_salt WHERE day != ?').bind(day),
  ]);
  return (await db.prepare('SELECT salt FROM landing_salt WHERE day = ?').bind(day).first<{ salt: string }>())!.salt;
}

/** Whether the visitor is signed in as the owner or a marked account: their visits are not the audience. */
async function insider(req: IncomingMessage): Promise<boolean> {
  const token = readCookie(req.headers.cookie ?? null, COOKIE);
  if (!token) return false;
  const row = await db
    .prepare('SELECT u.email, u.internal FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?')
    .bind(hashToken(token))
    .first<{ email: string; internal: number }>();
  if (!row) return false;
  const email = row.email.toLowerCase();
  return row.internal === 1 || email === OWNER_EMAIL || email.endsWith('@example.com');
}

const clip = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);

/** A view of the landing or a tap on "open the app", sent by landing/landing.js. Always 204. */
async function recordHit(req: IncomingMessage, res: ServerResponse) {
  // The body first: once the response has ended, the request stream is no longer there to read.
  let b: Record<string, unknown> | null = null;
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > 2048) break;
      chunks.push(c as Buffer);
    }
    if (size <= 2048) b = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    b = null;
  }
  res.writeHead(204).end();
  const ua = req.headers['user-agent'] ?? '';
  if (!b || !ua || BOT_UA.test(ua) || (await insider(req))) return;
  const kind = b.kind === 'open' ? 'open' : 'view';
  const day = new Date().toISOString().slice(0, 10);
  const ip = clientIpOf(req) ?? '';
  const visitor = createHash('sha256').update(`${await todaysSalt(day)}|${ip}|${ua}`).digest('hex').slice(0, 32);
  // Only where someone came from, never the page they were on there.
  let referrer: string | null = null;
  try {
    const host = new URL(String(b.ref ?? '')).hostname.replace(/^www\./, '');
    if (host && host !== HOSTS.landing && !host.endsWith(`.${HOSTS.landing}`)) referrer = host;
  } catch {
    // No referrer, or not a URL.
  }
  await db
    .prepare('INSERT OR IGNORE INTO landing_hits (day, visitor, kind, lang, path, referrer, source) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(day, visitor, kind, b.lang === 'en' ? 'en' : b.lang === 'ru' ? 'ru' : null, clip(b.path, 64), referrer, clip(b.source, 64))
    .run();
}
if (OWNER_EMAIL) {
  const r = db.prepare("UPDATE users SET email = ? WHERE id = 'u1' AND email = 'owner@localhost'").bind(OWNER_EMAIL);
  void r.run().then(({ changes }) => changes && console.log(`owner account claimed by ${OWNER_EMAIL}`));
}

/** What every API request runs with. */
const apiEnv = (req: IncomingMessage): Env => ({
  DB: db,
  mail,
  signups: SIGNUPS,
  devCode: DEV_CODE,
  clientIp: clientIpOf(req),
  origin: APP_ORIGIN,
  cookieDomain: COOKIE_DOMAIN,
  ownerEmail: OWNER_EMAIL,
});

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
        if (site === 'landing' && req.method === 'POST' && pathname === '/api/hit') await recordHit(req, res);
        else if (site === 'admin' && (await isOwner(req))) await serveAdmin(req, res, pathname);
        else if (req.method !== 'GET' && req.method !== 'HEAD') notFound(req, res);
        else if (site === 'landing') serveLanding(req, res, pathname);
        else notFound(req, res);
        return;
      }
      // The admin's API lives on admin.* alone. On a laptop the Vite page reaches it through
      // localhost, which is the app, so there it is let through (api/index.ts still checks the owner).
      if (pathname.startsWith('/api/admin/') && PRODUCTION) {
        res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'not_found', message: 'No such endpoint' }));
        return;
      }
      if (pathname.startsWith('/api/')) {
        await sendResponse(res, await handle(await toRequest(req), apiEnv(req)));
        if (process.env.LOG_REQUESTS) console.log(`${req.method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' }).end('Method not allowed');
        return;
      }
      if (pathname.startsWith('/og/') && (await serveAppOg(res, pathname))) return;
      const asset = pathname === '/index.html' ? null : resolveAsset(pathname);
      if (asset) {
        sendFile(res, asset, pathname.startsWith('/assets/'));
        return;
      }
      // Every other path is a client route: hand back the shell, its link preview filled in.
      if (!existsSync(join(CLIENT_DIR, 'index.html'))) {
        res.writeHead(500, { 'content-type': 'text/plain' }).end('Client build missing. Run npm run build.');
        return;
      }
      sendHtml(res, 200, await shell(req, pathname));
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
