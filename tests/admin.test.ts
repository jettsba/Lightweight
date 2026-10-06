import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { act, cohortsOf, platformOf, stats, users } from '../api/admin';
import { resolveSession } from '../api/auth';
import { type Db, openDatabase } from '../server/db';
import { migrate } from '../server/migrate';

const dir = mkdtempSync(join(tmpdir(), 'lw-admin-'));
let db: Db;
const OWNER = 'boss@lightweight.lol';
const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  const file = join(dir, 'test.db');
  migrate(file, new URL('../migrations/', import.meta.url).pathname);
  db = openDatabase(file);
  const now = new Date().toISOString();
  // The account the migrations start with is the owner's, as OWNER_EMAIL claims it in production.
  await db.prepare("UPDATE users SET email = ? WHERE id = 'u1'").bind(OWNER).run();
  await db.prepare("INSERT OR IGNORE INTO user_days (user_id, day) VALUES ('u1', ?)").bind(today).run();
  for (const [id, email] of [
    ['b', 'real.person@gmail.com'],
    ['c', 'ci@example.com'],
    ['d', 'friend@mail.ru'],
  ]) {
    await db.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)').bind(id, email, now).run();
    await db.prepare('INSERT INTO user_days (user_id, day) VALUES (?, ?)').bind(id, today).run();
  }
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the admin figures', () => {
  it('count real people only: not the owner, not @example.com, not marked accounts', async () => {
    let s = await stats(db, OWNER, 7);
    expect(s.users.total).toBe(2);
    expect(s.users.dau).toBe(2);
    await db.prepare("UPDATE users SET internal = 1 WHERE id = 'd'").run();
    s = await stats(db, OWNER, 7);
    expect(s.users.total).toBe(1);
    expect(s.series).toHaveLength(7);
    expect(s.series.at(-1)!.signups).toBe(1);
    await db.prepare("UPDATE users SET internal = 0 WHERE id = 'd'").run();
  });

  it('report a cohort window only once it has passed for its members', () => {
    const days = (...d: string[]) => new Set(d);
    const c = cohortsOf(
      [
        { created: '2026-09-07', days: days('2026-09-07', '2026-09-08', '2026-09-15') }, // back on day 1 and in week 2
        { created: '2026-09-08', days: days('2026-09-08') }, // never back
        { created: '2026-10-05', days: days('2026-10-05') }, // too new for any window yet
      ],
      '2026-10-06',
      6,
    );
    const sep7 = c.find((x) => x.week === '2026-09-07')!;
    expect(sep7.size).toBe(2);
    expect(sep7.d1).toEqual({ n: 1, of: 2 });
    expect(sep7.d7).toEqual({ n: 1, of: 2 });
    expect(sep7.d30).toEqual({ n: 0, of: 0 });
    expect(c.find((x) => x.week === '2026-10-05')!.d1).toEqual({ n: 0, of: 0 });
  });

  it('tell devices apart by their own description', () => {
    expect(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios');
    expect(platformOf('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe('android');
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('desktop');
    expect(platformOf(null)).toBe('other');
  });
});

describe('admin actions', () => {
  it('never touch the owner', async () => {
    await expect(act(db, OWNER, 'u1', 'block')).rejects.toMatchObject({ status: 409 });
  });

  it('block ends every session and keeps the account out until unblocked', async () => {
    const token = 'tok-b';
    const { hashToken } = await import('../server/auth');
    const later = new Date(Date.now() + 86_400_000).toISOString();
    await db
      .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)')
      .bind(hashToken(token), 'b', today, later, today)
      .run();
    const asB = new Request('http://x/', { headers: { cookie: `lw_session=${token}` } });
    expect(await resolveSession(db, asB)).toBe('b');
    await act(db, OWNER, 'b', 'block');
    expect(await resolveSession(db, asB)).toBeNull();
    expect((await users(db, OWNER, 'real.person'))[0]!.blocked).toBe(true);
    await act(db, OWNER, 'b', 'unblock');
    expect((await users(db, OWNER, 'real.person'))[0]!.blocked).toBe(false);
  });

  it('delete only with the address typed back, and log what was done', async () => {
    await expect(act(db, OWNER, 'd', 'delete', 'wrong@mail.ru')).rejects.toMatchObject({ status: 422 });
    await act(db, OWNER, 'd', 'delete', 'Friend@mail.ru');
    expect(await db.prepare("SELECT 1 FROM users WHERE id = 'd'").first()).toBeNull();
    const log = (await db.prepare('SELECT action, email FROM admin_log ORDER BY id').all<{ action: string; email: string }>()).results;
    expect(log.map((l) => l.action)).toEqual(['block', 'unblock', 'delete']);
    expect(log.at(-1)!.email).toBe('friend@mail.ru');
  });
});
