// The owner's admin (admin.lightweight.lol): the figures, the accounts, and what was done to them.
// server/main.ts lets nobody else reach it; every route here checks again (api/index.ts).
import type { Db, Row } from '../server/db.ts';
import { totalsOf } from '../shared/stats.ts';
import { removeAccount } from './auth.ts';
import { historyFor, nowIso } from './db.ts';
import { HttpError } from './http.ts';

const DAY = 86_400_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (day: string, n: number) => dayOf(Date.parse(`${day}T00:00:00Z`) + n * DAY);

/**
 * The people the figures are about. Left out: the owner, anything @example.com (development and
 * CI accounts), and whatever the admin marked internal. A SQL fragment on `u`, with its one bind.
 */
function real(ownerEmail: string): { sql: string; bind: string } {
  return { sql: "u.internal = 0 AND lower(u.email) != ? AND lower(u.email) NOT LIKE '%@example.com'", bind: ownerEmail };
}

export const isInternal = (email: string, internal: number, ownerEmail: string) =>
  internal === 1 || email.toLowerCase() === ownerEmail || email.toLowerCase().endsWith('@example.com');

/** What a device says it is, from the browser's own description. */
export function platformOf(ua: string | null): 'ios' | 'android' | 'desktop' | 'other' {
  if (!ua) return 'other';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Macintosh|Windows|X11|Linux|CrOS/i.test(ua)) return 'desktop';
  return 'other';
}

export interface Cohort {
  /** Monday of the signup week, UTC. */
  week: string;
  size: number;
  /** Came back the next day / in the second week / in the fifth week, of those old enough to have. */
  d1: { n: number; of: number };
  d7: { n: number; of: number };
  d30: { n: number; of: number };
}

/**
 * Weekly signup cohorts and how many came back: on day 1, in days 7–13, in days 30–36. A cohort
 * member counts toward a window only once the window has fully passed for them, so a week-old
 * cohort is not reported as losing everyone at day 30.
 */
export function cohortsOf(users: { created: string; days: Set<string> }[], today: string, weeks = 8): Cohort[] {
  const monday = (day: string) => {
    const d = new Date(`${day}T00:00:00Z`);
    return addDays(day, -((d.getUTCDay() + 6) % 7));
  };
  const thisWeek = monday(today);
  const out: Cohort[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const week = addDays(thisWeek, -7 * i);
    const members = users.filter((u) => monday(u.created) === week);
    const window = (from: number, to: number) => {
      const eligible = members.filter((u) => addDays(u.created, to) < today);
      const n = eligible.filter((u) => {
        for (let k = from; k <= to; k++) if (u.days.has(addDays(u.created, k))) return true;
        return false;
      }).length;
      return { n, of: eligible.length };
    };
    out.push({ week, size: members.length, d1: window(1, 1), d7: window(7, 13), d30: window(30, 36) });
  }
  return out;
}

export async function stats(db: Db, ownerEmail: string, range: number) {
  const r = real(ownerEmail);
  const today = dayOf(Date.now());
  const from = addDays(today, -(range - 1));
  const all = <T>(sql: string, ...bind: unknown[]) => db.prepare(sql).bind(...bind).all<T>().then((x) => x.results);
  const one = async (sql: string, ...bind: unknown[]) => Number((await db.prepare(sql).bind(...bind).first<{ n: number }>())?.n ?? 0);

  const users = await all<{ id: string; created_at: string }>(`SELECT u.id, u.created_at FROM users u WHERE ${r.sql}`, r.bind);
  const ids = new Set(users.map((u) => u.id));
  const visits = (await all<{ user_id: string; day: string }>('SELECT user_id, day FROM user_days')).filter((v) => ids.has(v.user_id));
  const daysOf = new Map<string, Set<string>>();
  for (const v of visits) (daysOf.get(v.user_id) ?? daysOf.set(v.user_id, new Set()).get(v.user_id)!).add(v.day);

  const activeSince = (since: string) => new Set(visits.filter((v) => v.day >= since).map((v) => v.user_id)).size;
  const createdSince = (since: string) => users.filter((u) => u.created_at.slice(0, 10) >= since).length;

  // Day by day across the range: zero where nothing happened, so a chart has no gaps.
  const series = Array.from({ length: range }, (_, i) => ({ day: addDays(from, i), signups: 0, active: 0, started: 0, done: 0, views: 0, opens: 0 }));
  const at = new Map(series.map((s) => [s.day, s]));
  for (const u of users) {
    const s = at.get(u.created_at.slice(0, 10));
    if (s) s.signups++;
  }
  for (const v of visits) {
    const s = at.get(v.day);
    if (s) s.active++;
  }
  const workouts = await all<{ started_at: string; status: string }>(
    `SELECT w.started_at, w.status FROM workouts w JOIN users u ON u.id = w.user_id WHERE ${r.sql}`,
    r.bind,
  );
  for (const w of workouts) {
    const s = at.get(w.started_at.slice(0, 10));
    if (s) {
      s.started++;
      if (w.status === 'done') s.done++;
    }
  }
  const hits = await all<{ day: string; kind: string }>('SELECT day, kind FROM landing_hits WHERE day >= ?', from);
  for (const h of hits) {
    const s = at.get(h.day);
    if (s) s[h.kind === 'open' ? 'opens' : 'views']++;
  }

  // Training totals counted exactly as the profile counts them, then summed.
  let sets = 0;
  let volume = 0;
  let trained = 0;
  for (const u of users) {
    const t = totalsOf(await historyFor(db, u.id));
    sets += t.sets;
    volume += t.volume;
    trained += t.trained;
  }

  const plansOf = (where: string) => one(`SELECT count(*) AS n FROM plans p JOIN users u ON u.id = p.user_id WHERE p.archived_at IS NULL AND ${r.sql} ${where}`, r.bind);
  const makersOf = (where: string) =>
    one(`SELECT count(DISTINCT p.user_id) AS n FROM plans p JOIN users u ON u.id = p.user_id WHERE ${r.sql} ${where}`, r.bind);

  const platforms = { ios: 0, android: 0, desktop: 0, other: 0 };
  const seen = await all<{ user_id: string; user_agent: string | null }>(
    `SELECT s.user_id, s.user_agent FROM sessions s JOIN users u ON u.id = s.user_id WHERE ${r.sql} AND s.last_seen_at >= ?`,
    r.bind,
    `${addDays(today, -29)}T00:00:00Z`,
  );
  const counted = new Set<string>();
  for (const s of seen) {
    const key = `${s.user_id}:${platformOf(s.user_agent)}`;
    if (counted.has(key)) continue;
    counted.add(key);
    platforms[platformOf(s.user_agent)]++;
  }

  return {
    today,
    range,
    users: {
      total: users.length,
      new1: createdSince(today),
      new7: createdSince(addDays(today, -6)),
      new30: createdSince(addDays(today, -29)),
      dau: activeSince(today),
      wau: activeSince(addDays(today, -6)),
      mau: activeSince(addDays(today, -29)),
    },
    training: {
      done: workouts.filter((w) => w.status === 'done').length,
      // Started and never finished, more than a day ago: walked away from.
      abandoned: workouts.filter((w) => w.status === 'active' && Date.parse(w.started_at) < Date.now() - DAY).length,
      sets,
      volume,
      trained,
    },
    plans: {
      total: await plansOf(''),
      own: await plansOf('AND p.source_plan_id IS NULL'),
      imported: await plansOf('AND p.source_plan_id IS NOT NULL'),
      public: await plansOf('AND p.is_public = 1'),
      makers: await makersOf('AND p.source_plan_id IS NULL'),
      importers: await makersOf('AND p.source_plan_id IS NOT NULL'),
    },
    photos: await one('SELECT count(*) AS n FROM media m JOIN users u ON u.id = m.user_id WHERE ' + r.sql, r.bind),
    platforms,
    series,
    cohorts: cohortsOf(
      users.map((u) => ({ created: u.created_at.slice(0, 10), days: daysOf.get(u.id) ?? new Set() })),
      today,
    ),
  };
}

export async function landing(db: Db, range: number) {
  const from = addDays(dayOf(Date.now()), -(range - 1));
  const rows = (await db.prepare('SELECT kind, lang, referrer, source FROM landing_hits WHERE day >= ?').bind(from).all<Row>()).results;
  const tally = (pick: (r: Row) => unknown) => {
    const m = new Map<string, number>();
    for (const r of rows.filter((x) => x.kind === 'view')) {
      const k = String(pick(r) ?? '—');
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([key, n]) => ({ key, n }));
  };
  return {
    range,
    views: rows.filter((r) => r.kind === 'view').length,
    opens: rows.filter((r) => r.kind === 'open').length,
    referrers: tally((r) => r.referrer),
    sources: tally((r) => r.source),
    langs: tally((r) => r.lang),
  };
}

export async function users(db: Db, ownerEmail: string, q: string) {
  const like = `%${q.trim().toLowerCase()}%`;
  const rows = (
    await db
      .prepare(
        `SELECT u.id, u.email, u.name, u.created_at, u.internal, u.blocked_at,
           (SELECT max(day) FROM user_days d WHERE d.user_id = u.id) AS last_day,
           (SELECT count(*) FROM user_days d WHERE d.user_id = u.id) AS days,
           (SELECT count(*) FROM workouts w WHERE w.user_id = u.id AND w.status = 'done') AS workouts,
           (SELECT count(*) FROM plans p WHERE p.user_id = u.id AND p.archived_at IS NULL) AS plans,
           (SELECT count(*) FROM sessions s WHERE s.user_id = u.id) AS sessions
         FROM users u
         WHERE lower(u.email) LIKE ? OR lower(coalesce(u.name, '')) LIKE ?
         ORDER BY u.created_at DESC LIMIT 500`,
      )
      .bind(like, like)
      .all<Row>()
  ).results;
  return rows.map((r) => ({
    id: String(r.id),
    email: String(r.email),
    name: r.name ? String(r.name) : null,
    createdAt: String(r.created_at),
    lastDay: r.last_day ? String(r.last_day) : null,
    days: Number(r.days),
    workouts: Number(r.workouts),
    plans: Number(r.plans),
    sessions: Number(r.sessions),
    internal: isInternal(String(r.email), Number(r.internal), ownerEmail),
    marked: Number(r.internal) === 1,
    blocked: !!r.blocked_at,
    owner: String(r.email).toLowerCase() === ownerEmail,
  }));
}

/** One account: its counts and devices, never the content of its log. */
export async function user(db: Db, ownerEmail: string, id: string) {
  const [row] = (await users(db, ownerEmail, '')).filter((u) => u.id === id);
  if (!row) throw new HttpError(404, 'not_found', 'No such account');
  const t = totalsOf(await historyFor(db, id));
  const sessions = (
    await db.prepare('SELECT created_at, last_seen_at, user_agent FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC').bind(id).all<Row>()
  ).results.map((s) => ({ createdAt: String(s.created_at), lastSeenAt: String(s.last_seen_at), platform: platformOf(s.user_agent as string | null) }));
  const days = (
    await db.prepare('SELECT day FROM user_days WHERE user_id = ? AND day >= ? ORDER BY day').bind(id, addDays(dayOf(Date.now()), -89)).all<{ day: string }>()
  ).results.map((d) => d.day);
  const plans = (
    await db
      .prepare('SELECT name, source_plan_id, is_public FROM plans WHERE user_id = ? AND archived_at IS NULL ORDER BY created_at')
      .bind(id)
      .all<Row>()
  ).results.map((p) => ({ name: String(p.name), imported: !!p.source_plan_id, public: Number(p.is_public) === 1 }));
  return { ...row, totals: t, sessions, days, plans };
}

async function log(db: Db, action: string, target: { id: string; email: string } | null, detail?: string) {
  await db
    .prepare('INSERT INTO admin_log (at, action, user_id, email, detail) VALUES (?, ?, ?, ?, ?)')
    .bind(nowIso(), action, target?.id ?? null, target?.email ?? null, detail ?? null)
    .run();
}

export type AdminAction = 'signout' | 'block' | 'unblock' | 'mark' | 'unmark' | 'delete';

/** What the admin can do to an account. Never to the owner's own: that is how one locks oneself out. */
export async function act(db: Db, ownerEmail: string, id: string, action: AdminAction, confirm?: string): Promise<void> {
  const target = await db.prepare('SELECT id, email FROM users WHERE id = ?').bind(id).first<{ id: string; email: string }>();
  if (!target) throw new HttpError(404, 'not_found', 'No such account');
  if (target.email.toLowerCase() === ownerEmail) throw new HttpError(409, 'owner', 'Not on your own account');
  switch (action) {
    case 'signout':
      await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
      break;
    case 'block':
      await db.batch([
        db.prepare('UPDATE users SET blocked_at = ? WHERE id = ?').bind(nowIso(), id),
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
      ]);
      break;
    case 'unblock':
      await db.prepare('UPDATE users SET blocked_at = NULL WHERE id = ?').bind(id).run();
      break;
    case 'mark':
    case 'unmark':
      await db.prepare('UPDATE users SET internal = ? WHERE id = ?').bind(action === 'mark' ? 1 : 0, id).run();
      break;
    case 'delete':
      // The address typed back, as the account's own delete asks for it.
      if ((confirm ?? '').trim().toLowerCase() !== target.email.toLowerCase()) throw new HttpError(422, 'confirm', 'Type the address to confirm');
      await removeAccount(db, id);
      break;
    default:
      throw new HttpError(400, 'action', 'Unknown action');
  }
  await log(db, action, target);
}

export async function journal(db: Db) {
  return (await db.prepare('SELECT at, action, email, detail FROM admin_log ORDER BY id DESC LIMIT 300').all<Row>()).results.map((r) => ({
    at: String(r.at),
    action: String(r.action),
    email: r.email ? String(r.email) : null,
    detail: r.detail ? String(r.detail) : null,
  }));
}
