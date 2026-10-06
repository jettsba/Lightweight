import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const CODE_TTL_MIN = 15;
export const CODE_MAX_ATTEMPTS = 5;
export const SESSION_DAYS = 90;

/** Six digits, zero-padded. `randomInt` is the cryptographic one, not `Math.random`. */
export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** The database never holds a code or a session token, only this. */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Constant-time compare of two hex digests. Lengths are fixed, so a mismatch cannot be
 *  measured from how long the comparison took. */
export function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export const COOKIE = 'lw_session';

/** `Secure` is unconditional: the app is HTTPS-only in production, and every current browser
 *  exempts localhost from the Secure rule, so development is unaffected.
 *  `domain` is the bare domain in production, so the session signed in on app.* also opens
 *  admin.* (server/main.ts); unset, the cookie stays on the host that set it. */
export function sessionCookie(token: string, maxAgeSec: number, domain?: string): string {
  return `${COOKIE}=${token}; Path=/;${domain ? ` Domain=${domain};` : ''} HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function clearedCookie(domain?: string): string {
  return `${COOKIE}=; Path=/;${domain ? ` Domain=${domain};` : ''} HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    return part.slice(eq + 1).trim().replace(/^"|"$/g, '') || null;
  }
  return null;
}

/** Loose on purpose. The address is proved by the code arriving, not by a regular expression;
 *  this only rejects what cannot be an address at all. */
export function normaliseEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  if (e.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e)) return null;
  return e;
}
