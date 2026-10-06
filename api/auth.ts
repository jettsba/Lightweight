import type { Db } from '../server/db.ts';
import {
  CODE_MAX_ATTEMPTS, CODE_TTL_MIN, COOKIE, clearedCookie, generateCode, hashToken, newSessionToken,
  normaliseEmail, readCookie, sameHash, SESSION_DAYS, sessionCookie,
} from '../server/auth.ts';
import { loginCodeEmail } from '../server/mail-templates.ts';
import { allow, LIMITS } from '../server/ratelimit.ts';
import type { Mailer } from '../server/mail.ts';
import { body, HttpError, json, noContent } from './http.ts';
import { nowIso } from './db.ts';

export interface AuthEnv {
  DB: Db;
  mail: Mailer;
  signups: 'open' | 'closed';
  /** Dev and CI only; `main.ts` refuses to start with this set in production. */
  devCode?: string;
  clientIp?: string;
  /** Public base URL, for the images the email links to. */
  origin?: string;
  /** The session cookie's Domain: the bare domain in production, so admin.* shares it. */
  cookieDomain?: string;
}

const iso = (ms: number) => new Date(ms).toISOString();

/**
 * Asks for a code. Always 204 — whether the address is known, whether signups are open and
 * whether a limit was hit must all look identical from outside, or the endpoint becomes a way
 * to find out who has an account here.
 */
export async function requestCode(req: Request, env: AuthEnv): Promise<Response> {
  const b = await body<{ email?: unknown }>(req);
  const email = normaliseEmail(b.email);
  if (!email) return noContent();

  const ip = env.clientIp ?? 'unknown';
  if (!allow(`code:${email}`, LIMITS.codePerEmail)) return noContent();
  if (!allow(`code:${ip}`, LIMITS.codePerIp)) return noContent();

  const known = await env.DB.prepare('SELECT id, blocked_at FROM users WHERE email = ?').bind(email).first<{ id: string; blocked_at: string | null }>();
  if (!known && env.signups !== 'open') return noContent();
  // Blocked from the admin: no code, and no way to tell from the outside.
  if (known?.blocked_at) return noContent();

  // Only the hash is stored, so an existing code cannot be read back and resent — a new one
  // is minted. What is preserved is the expiry: asking again does not buy another fifteen
  // minutes, which is what stops "resend" being a way to hold a code open indefinitely.
  const live = await env.DB
    .prepare('SELECT expires_at FROM login_codes WHERE email = ? AND expires_at > ?')
    .bind(email, nowIso())
    .first<{ expires_at: string }>();

  const code = generateCode();
  await env.DB
    .prepare(`INSERT INTO login_codes (email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, 0, ?)
              ON CONFLICT (email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at,
                attempts = 0, created_at = excluded.created_at`)
    .bind(email, hashToken(code), live?.expires_at ?? iso(Date.now() + CODE_TTL_MIN * 60_000), nowIso())
    .run();

  // The global cap is checked last: it should not be spent on requests the limits above
  // already refused.
  if (!allow('send:global', LIMITS.sendPerDay)) {
    console.warn('daily mail cap reached — no more sign-in codes will go out for now');
    return noContent();
  }

  const mail = loginCodeEmail(code, CODE_TTL_MIN, env.origin);
  try {
    await env.mail.send(email, mail.subject, mail.html, mail.text);
  } catch (e) {
    // Still 204: a provider outage must not be distinguishable from an unknown address.
    console.error('could not send the sign-in code', e);
  }
  return noContent();
}

/** Verifies a code and starts a session. First code for an unknown address creates the account. */
export async function createSession(req: Request, env: AuthEnv): Promise<Response> {
  const b = await body<{ email?: unknown; code?: unknown }>(req);
  const email = normaliseEmail(b.email);
  const code = typeof b.code === 'string' ? b.code.replace(/\D/g, '') : '';
  if (!email || code.length !== 6) throw new HttpError(401, 'invalid_code', 'That code did not work');
  if (!allow(`verify:${email}`, LIMITS.verifyPerEmail)) throw new HttpError(429, 'too_many', 'Too many tries. Wait a few minutes.');

  const dev = env.devCode && code === env.devCode;
  if (!dev) {
    const row = await env.DB
      .prepare('SELECT code_hash, expires_at, attempts FROM login_codes WHERE email = ?')
      .bind(email)
      .first<{ code_hash: string; expires_at: string; attempts: number }>();

    if (!row || row.expires_at <= nowIso() || row.attempts >= CODE_MAX_ATTEMPTS) {
      if (row) await env.DB.prepare('DELETE FROM login_codes WHERE email = ?').bind(email).run();
      throw new HttpError(401, 'code_expired', 'That code has expired. Ask for a new one.');
    }
    if (!sameHash(row.code_hash, hashToken(code))) {
      await env.DB.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE email = ?').bind(email).run();
      throw new HttpError(401, 'invalid_code', 'That code did not work');
    }
    await env.DB.prepare('DELETE FROM login_codes WHERE email = ?').bind(email).run();
  }

  let user = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
  if (!user) {
    if (env.signups !== 'open') throw new HttpError(403, 'closed', 'This server is not taking new accounts');
    const id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)').bind(id, email, nowIso()).run();
    user = { id };
  }

  const token = newSessionToken();
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  await env.DB
    .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(hashToken(token), user.id, nowIso(), iso(Date.now() + maxAge * 1000), nowIso(), (req.headers.get('user-agent') ?? '').slice(0, 200))
    .run();

  return json({ email }, 200, { 'set-cookie': sessionCookie(token, maxAge, env.cookieDomain) });
}

export async function endSession(req: Request, env: AuthEnv): Promise<Response> {
  const token = readCookie(req.headers.get('cookie'), COOKIE);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hashToken(token)).run();
  return noContent({ 'set-cookie': clearedCookie(env.cookieDomain) });
}

/** The signed-in user, or null. Slides the expiry forward so an app in regular use never
 *  asks again. */
export async function resolveSession(db: Db, req: Request): Promise<string | null> {
  const token = readCookie(req.headers.get('cookie'), COOKIE);
  if (!token) return null;
  const hash = hashToken(token);
  const row = await db
    .prepare('SELECT s.user_id, s.expires_at, u.blocked_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?')
    .bind(hash)
    .first<{ user_id: string; expires_at: string; blocked_at: string | null }>();
  if (!row) return null;
  if (row.expires_at <= nowIso() || row.blocked_at) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run();
    return null;
  }
  const now = nowIso();
  const fresh = iso(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.batch([
    db.prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?').bind(now, fresh, hash),
    // The day's visit, once (migrations/0010_activity.sql): what active users and retention count.
    db.prepare('INSERT OR IGNORE INTO user_days (user_id, day) VALUES (?, ?)').bind(row.user_id, now.slice(0, 10)),
  ]);
  return row.user_id;
}

export async function me(env: AuthEnv, userId: string): Promise<Response> {
  const row = await env.DB.prepare('SELECT email, created_at FROM users WHERE id = ?').bind(userId).first<{ email: string; created_at: string }>();
  const sessions = await env.DB.prepare('SELECT count(*) AS n FROM sessions WHERE user_id = ?').bind(userId).first<{ n: number }>();
  return json({ email: row?.email ?? null, createdAt: row?.created_at ?? null, sessions: Number(sessions?.n ?? 0) });
}

/** Signs out everywhere else, keeping the session that asked. */
export async function endOtherSessions(req: Request, env: AuthEnv, userId: string): Promise<Response> {
  const token = readCookie(req.headers.get('cookie'), COOKIE);
  await env.DB
    .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
    .bind(userId, token ? hashToken(token) : '')
    .run();
  return noContent();
}

export async function deleteAccount(req: Request, env: AuthEnv, userId: string): Promise<Response> {
  const b = await body<{ email?: unknown }>(req);
  const typed = normaliseEmail(b.email);
  const row = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(userId).first<{ email: string }>();
  if (!typed || !row || typed !== row.email.toLowerCase()) {
    throw new HttpError(422, 'confirm', 'Type your email address to confirm');
  }
  await removeAccount(env.DB, userId);
  return noContent({ 'set-cookie': clearedCookie(env.cookieDomain) });
}

/** An account and everything in it: by its owner from Settings, or by the admin (api/admin.ts). */
export async function removeAccount(db: Db, userId: string): Promise<void> {
  // Workouts and body metrics reference the user; the cascades take the rest with them.
  await db.prepare('UPDATE users SET active_plan_id = NULL WHERE id = ?').bind(userId).run();
  await db.prepare('DELETE FROM workouts WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM body_metrics WHERE user_id = ?').bind(userId).run();
  // Plans go with the account. One that another account still has workouts on (only Batumi, from
  // before plans had owners) is orphaned and archived instead: deleting it would break their log.
  // A plan's logged exercises can only be logged by its owner now, so after the workouts above
  // nothing else of this person's holds a delete back.
  await db
    .prepare(`UPDATE plans SET user_id = NULL, archived_at = ? WHERE user_id = ?
              AND EXISTS (SELECT 1 FROM workouts w WHERE w.plan_id = plans.id)`)
    .bind(new Date().toISOString(), userId)
    .run();
  await db.prepare('DELETE FROM plans WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();
}
