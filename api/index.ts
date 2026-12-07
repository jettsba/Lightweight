import type { Bootstrap, PlanSummary, Profile, SaveExerciseBody, SetEntry } from '../shared/types.ts';
import type { Db } from '../server/db.ts';
import type { Mailer } from '../server/mail.ts';
import {
  createSession, deleteAccount, endOtherSessions, endSession, me, requestCode, resolveSession,
} from './auth.ts';
import { readDoc, type PlanDoc, validatePlan } from '../shared/plan.ts';
import * as admin from './admin.ts';
import { body, HttpError, json } from './http.ts';
import { allow, LIMITS } from '../server/ratelimit.ts';
import {
  createPlan, deletePlan, duplicatePlan, exerciseNames, importShared, loadDoc, ownPlan, publishPlan, saveInfo, savePlan, sharedPlan, unpublishPlan,
} from './plans.ts';
import {
  activePlanId, BODY_FIELDS, bodySummary, exercisesByIds, getWorkout, historyFor, lastFor, loadPlan, logsOfWorkout, nowIso, summary, toWorkout, workoutDetail,
} from './db.ts';

export interface Env {
  DB: Db;
  mail: Mailer;
  /** `closed` is an emergency valve, not a product mode: signing up is open by design. */
  signups: 'open' | 'closed';
  /** Dev and CI only; `main.ts` refuses to start with this set in production. */
  devCode?: string;
  clientIp?: string;
  /** Public base URL, for the images the sign-in email links to. */
  origin?: string;
  /** The session cookie's Domain (server/auth.ts). */
  cookieDomain?: string;
  /** The one account the admin opens for (OWNER_EMAIL), lowercased. */
  ownerEmail?: string;
}

type Handler = (ctx: { req: Request; env: Env; params: Record<string, string>; url: URL; userId: string }) => Promise<Response>;
const routes: { method: string; pattern: RegExp; keys: string[]; handler: Handler }[] = [];
function route(method: string, path: string, handler: Handler) {
  const keys: string[] = [];
  const pattern = new RegExp(`^${path.replace(/:(\w+)/g, (_, k: string) => (keys.push(k), '([^/]+)'))}$`);
  routes.push({ method, pattern, keys, handler });
}

// ---------- validation ----------
const isNum = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
function optNum(v: unknown, max: number, field: string): number | null {
  if (v === null || v === undefined) return null;
  if (!isNum(v, max)) throw new HttpError(422, 'invalid', `${field} must be a number between 0 and ${max}`);
  return Math.round((v as number) * 100) / 100;
}
function optInt(v: unknown, max: number, field: string): number | null {
  const n = optNum(v, max, field);
  if (n !== null && !Number.isInteger(n)) throw new HttpError(422, 'invalid', `${field} must be a whole number`);
  return n;
}

function parseSave(raw: unknown): SaveExerciseBody {
  const b = (raw ?? {}) as Record<string, unknown>;
  if (b.feeling !== null && b.feeling !== undefined && b.feeling !== 'light' && b.feeling !== 'normal' && b.feeling !== 'heavy') {
    throw new HttpError(422, 'invalid', 'feeling must be light, normal, heavy or null');
  }
  if (!Array.isArray(b.sets) || b.sets.length > 10) throw new HttpError(422, 'invalid', 'sets must be a list of at most 10');
  const seen = new Set<number>();
  const sets: SetEntry[] = b.sets.map((s: unknown) => {
    const o = (s ?? {}) as Record<string, unknown>;
    const idx = optInt(o.idx, 9, 'set index');
    if (idx === null || seen.has(idx)) throw new HttpError(422, 'invalid', 'each set needs a unique index');
    seen.add(idx);
    return {
      idx, weight: optNum(o.weight, 1000, 'set weight'), reps: optInt(o.reps, 200, 'reps'), distance: optNum(o.distance, 2000, 'distance'),
      seconds: optInt(o.seconds, 86_400, 'seconds'),
    };
  });
  return {
    weight: optNum(b.weight, 1000, 'weight'),
    feeling: (b.feeling as SaveExerciseBody['feeling']) ?? 'normal',
    dropWeight: optNum(b.dropWeight, 1000, 'drop weight'),
    dropReps: optInt(b.dropReps, 200, 'drop reps'),
    sets,
  };
}

// ---------- routes ----------
route('GET', '/api/health', async () => json({ ok: true, time: nowIso() }));

route('POST', '/api/auth/code', async ({ req, env }) => requestCode(req, env));
route('POST', '/api/auth/session', async ({ req, env }) => createSession(req, env));
route('DELETE', '/api/auth/session', async ({ req, env }) => endSession(req, env));
route('GET', '/api/auth/me', async ({ env, userId }) => me(env, userId));
route('DELETE', '/api/auth/sessions', async ({ req, env, userId }) => endOtherSessions(req, env, userId));
route('DELETE', '/api/auth/account', async ({ req, env, userId }) => deleteAccount(req, env, userId));

route('GET', '/api/bootstrap', async ({ env, userId }) => {
  const db = env.DB;
  const planId = await activePlanId(db, userId);
  const [plan, profile, plans, active, lastDone, done, body] = await Promise.all([
    planId ? loadPlan(db, planId) : null,
    db.prepare('SELECT name, age, height, sex FROM users WHERE id = ?').bind(userId).first<Profile>(),
    db
      .prepare(`SELECT p.id, p.name, p.description, p.weeks, p.is_public, p.share_code, p.share_weights,
                  (SELECT count(*) FROM plan_days d WHERE d.plan_id = p.id AND d.archived_at IS NULL) AS days
                FROM plans p WHERE p.user_id = ? AND p.archived_at IS NULL ORDER BY p.created_at, p.id`)
      .bind(userId)
      .all<{ id: string; name: string; description: string; weeks: number; days: number; is_public: number; share_code: string | null; share_weights: number }>(),
    db.prepare("SELECT * FROM workouts WHERE user_id = ? AND status = 'active' LIMIT 1").bind(userId).first<Record<string, unknown>>(),
    planId
      ? db
          .prepare("SELECT day_code, day_title, finished_at FROM workouts WHERE user_id = ? AND status = 'done' AND plan_id = ? ORDER BY finished_at DESC LIMIT 1")
          .bind(userId, planId)
          .first<{ day_code: string; day_title: string | null; finished_at: string }>()
      : null,
    db.prepare("SELECT count(*) AS n FROM workouts WHERE user_id = ? AND status = 'done'").bind(userId).first<{ n: number }>(),
    bodySummary(db, userId),
  ]);
  const out: Bootstrap = {
    profile: { name: profile?.name ?? null, age: profile?.age ?? null, height: profile?.height ?? null, sex: profile?.sex ?? null },
    plans: plans.results.map(
      (p): PlanSummary => ({
        id: p.id, name: p.name, description: p.description, days: Number(p.days), weeks: Number(p.weeks), active: p.id === planId,
        isPublic: p.is_public === 1, shareCode: p.share_code, shareWeights: p.share_weights === 1,
      }),
    ),
    plan,
    active: active ? toWorkout(active) : null,
    lastDone: lastDone ? { dayCode: lastDone.day_code, dayTitle: lastDone.day_title, finishedAt: lastDone.finished_at } : null,
    doneCount: Number(done?.n ?? 0),
    body,
  };
  return json(out);
});

route('POST', '/api/workouts', async ({ req, env, userId }) => {
  const db = env.DB;
  const b = await body<{ dayCode?: unknown; week?: unknown; date?: unknown }>(req);
  const planId = await activePlanId(db, userId);
  const plan = planId ? await loadPlan(db, planId) : null;
  if (!plan) throw new HttpError(409, 'no_plan', 'Make or add a plan first');
  const day = plan.days.find((d) => d.code === b.dayCode);
  if (!day) throw new HttpError(422, 'invalid', 'Unknown day');
  if (typeof b.week !== 'number' || !Number.isInteger(b.week) || b.week < 1 || b.week > 520) throw new HttpError(422, 'invalid', 'Week out of range');

  const existing = await db.prepare("SELECT * FROM workouts WHERE user_id = ? AND status = 'active' LIMIT 1").bind(userId).first<Record<string, unknown>>();
  if (existing) return json({ error: 'active_exists', message: 'A workout is already in progress', workoutId: existing.id }, 409);

  // Week 1 is the day the plan is first trained, not the day it was made: the first workout moves
  // the start date to today (the phone's calendar day) and is week 1 whatever the phone counted.
  const first = !(await db.prepare('SELECT 1 FROM workouts WHERE plan_id = ? LIMIT 1').bind(plan.id).first());
  const today = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : nowIso().slice(0, 10);
  if (first) await db.prepare('UPDATE plans SET start_date = ? WHERE id = ?').bind(today, plan.id).run();

  const id = crypto.randomUUID();
  await db
    .prepare(`INSERT INTO workouts (id, plan_id, day_code, week, started_at, status, user_id, plan_name, day_title)
              VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`)
    .bind(id, plan.id, day.code, first ? 1 : b.week, nowIso(), userId, plan.name, day.title)
    .run();
  const w = await getWorkout(db, id, userId);
  return json(await workoutDetail(db, w!, userId), 201);
});

route('POST', '/api/plans/:id/activate', async ({ env, params, userId }) => {
  const p = await ownPlan(env.DB, params.id!, userId);
  // A running workout belongs to the plan it started on; switching under it would leave Home
  // showing one plan's days around another plan's session.
  const running = await env.DB.prepare("SELECT 1 FROM workouts WHERE user_id = ? AND status = 'active' LIMIT 1").bind(userId).first();
  if (running) throw new HttpError(409, 'workout_active', 'Finish or stop the workout first');
  await env.DB.prepare('UPDATE users SET active_plan_id = ? WHERE id = ?').bind(p.id, userId).run();
  return json({ ok: true });
});

function docOr422(raw: unknown): PlanDoc {
  const doc = readDoc(raw);
  const issues = validatePlan(doc);
  // The editor runs the same rules first, so this is a guard, not a conversation.
  if (issues.length) throw new HttpError(422, 'invalid_plan', `Plan has ${issues.length} problem(s), first: ${issues[0]!.path} ${issues[0]!.code}`);
  return doc;
}

route('GET', '/api/plans/:id', async ({ env, params, userId }) => {
  await ownPlan(env.DB, params.id!, userId);
  return json(await loadDoc(env.DB, params.id!));
});

route('POST', '/api/plans', async ({ req, env, userId }) => {
  const doc = docOr422(await body(req));
  const count = await env.DB.prepare('SELECT count(*) AS n FROM plans WHERE user_id = ? AND archived_at IS NULL').bind(userId).first<{ n: number }>();
  if (Number(count?.n ?? 0) >= 50) throw new HttpError(409, 'too_many_plans', 'That is a lot of plans. Delete one first.');
  return json({ id: await createPlan(env.DB, userId, doc) }, 201);
});

route('PUT', '/api/plans/:id', async ({ req, env, params, userId }) => {
  await savePlan(env.DB, userId, params.id!, docOr422(await body(req)));
  return json({ ok: true });
});

route('POST', '/api/plans/:id/duplicate', async ({ req, env, params, userId }) => {
  const b = await body<{ name?: unknown }>(req).catch(() => ({}) as { name?: unknown });
  const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null;
  return json({ id: await duplicatePlan(env.DB, userId, params.id!, (n) => name ?? `${n} (copy)`) }, 201);
});

route('DELETE', '/api/plans/:id', async ({ env, params, userId }) => {
  await deletePlan(env.DB, userId, params.id!);
  return json({ ok: true });
});

route('POST', '/api/plans/:id/publish', async ({ req, env, params, userId }) => {
  const b = await body<{ weights?: unknown }>(req).catch(() => ({}) as { weights?: unknown });
  return json({ code: await publishPlan(env.DB, userId, params.id!, b.weights === true) });
});

route('POST', '/api/plans/:id/unpublish', async ({ env, params, userId }) => {
  await unpublishPlan(env.DB, userId, params.id!);
  return json({ ok: true });
});

route('GET', '/api/shared/:code', async ({ env, params }) => {
  // Seven digits are guessable one by one; this keeps guessing slow. A private plan is not
  // reachable at all, guessed or not.
  if (!allow(`shared:${env.clientIp ?? 'unknown'}`, LIMITS.sharedPerIp)) throw new HttpError(429, 'too_many', 'Too many tries. Wait a little.');
  return json(await sharedPlan(env.DB, params.code!));
});

route('POST', '/api/shared/:code/import', async ({ req, env, params, userId }) => {
  if (!allow(`shared:${env.clientIp ?? 'unknown'}`, LIMITS.sharedPerIp)) throw new HttpError(429, 'too_many', 'Too many tries. Wait a little.');
  const b = await body<{ replace?: unknown }>(req).catch(() => ({}) as { replace?: unknown });
  return json(await importShared(env.DB, userId, params.code!, b.replace === true), 201);
});

// ---------- photos (docs/EDITOR.md §10)
/** The phone has already cropped, scaled and re-encoded the photo (which also drops its EXIF and
 *  its GPS); the server only checks it is a JPEG or WebP of a sane size and stores it once. */
const MEDIA_MAX = 900_000;
function sniff(b: Uint8Array): 'image/jpeg' | 'image/webp' | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

route('POST', '/api/media', async ({ req, env, userId }) => {
  if (!allow(`media:${userId}`, LIMITS.mediaPerUser)) throw new HttpError(429, 'too_many', 'Too many uploads. Wait a little.');
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MEDIA_MAX) throw new HttpError(413, 'too_large', 'That photo is too large');
  const mime = sniff(bytes);
  if (!mime) throw new HttpError(415, 'not_an_image', 'Only JPEG or WebP photos');
  const id = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
  await env.DB
    .prepare('INSERT INTO media (id, user_id, mime, bytes, data, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET created_at = excluded.created_at')
    .bind(id, userId, mime, bytes.length, bytes, nowIso())
    .run();
  return json({ id }, 201);
});

route('GET', '/api/media/:id', async ({ env, params }) => {
  const row = /^[0-9a-f]{64}$/.test(params.id!)
    ? await env.DB.prepare('SELECT mime, data FROM media WHERE id = ?').bind(params.id!).first<{ mime: string; data: Uint8Array }>()
    : null;
  if (!row) throw new HttpError(404, 'not_found', 'No such photo');
  // The id is the content's hash, so the bytes behind it never change: cache it for good.
  return new Response(new Uint8Array(row.data), {
    headers: {
      'content-type': row.mime,
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
    },
  });
});

route('PUT', '/api/exercises/:id/info', async ({ req, env, params, userId }) =>
  json(await saveInfo(env.DB, userId, params.id!, await body<{ tips?: unknown; photoId?: unknown }>(req))),
);

// ---- the owner's admin (api/admin.ts). server/main.ts only lets the owner's requests on
// admin.* reach these; each checks again, so a slip in the routing is still a 404.

async function requireOwner(env: Env, userId: string): Promise<string> {
  const owner = env.ownerEmail;
  const row = owner ? await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(userId).first<{ email: string }>() : null;
  if (!owner || row?.email.toLowerCase() !== owner) throw new HttpError(404, 'not_found', 'No such endpoint');
  if (!allow(`admin:${userId}`, LIMITS.adminPerOwner)) throw new HttpError(429, 'too_many', 'Slow down');
  return owner;
}
const rangeOf = (url: URL) => {
  const n = Number(url.searchParams.get('days'));
  return [7, 30, 90, 365].includes(n) ? n : 30;
};

route('GET', '/api/admin/stats', async ({ env, url, userId }) => json(await admin.stats(env.DB, await requireOwner(env, userId), rangeOf(url))));
route('GET', '/api/admin/landing', async ({ env, url, userId }) => {
  await requireOwner(env, userId);
  return json(await admin.landing(env.DB, rangeOf(url)));
});
route('GET', '/api/admin/users', async ({ env, url, userId }) =>
  json({ users: await admin.users(env.DB, await requireOwner(env, userId), url.searchParams.get('q') ?? '') }),
);
route('GET', '/api/admin/users/:id', async ({ env, params, userId }) => json(await admin.user(env.DB, await requireOwner(env, userId), params.id!)));
route('POST', '/api/admin/users/:id/:action', async ({ req, env, params, userId }) => {
  const owner = await requireOwner(env, userId);
  const b = await body<{ confirm?: unknown }>(req).catch(() => ({}) as { confirm?: unknown });
  await admin.act(env.DB, owner, params.id!, params.action as admin.AdminAction, typeof b.confirm === 'string' ? b.confirm : undefined);
  return json({ ok: true });
});
route('GET', '/api/admin/log', async ({ env, userId }) => {
  await requireOwner(env, userId);
  return json({ log: await admin.journal(env.DB) });
});

route('GET', '/api/exercise-names', async ({ env, userId }) => json({ names: await exerciseNames(env.DB, userId) }));

route('GET', '/api/workouts/:id', async ({ env, params, userId }) => {
  const w = await getWorkout(env.DB, params.id!, userId);
  if (!w) throw new HttpError(404, 'not_found', 'Workout not found');
  return json(await workoutDetail(env.DB, w, userId));
});

route('PUT', '/api/workouts/:id/exercises/:exerciseId', async ({ req, env, params, userId }) => {
  const db = env.DB;
  const w = await getWorkout(db, params.id!, userId);
  if (!w) throw new HttpError(404, 'not_found', 'Workout not found');
  if (w.status !== 'active') throw new HttpError(409, 'finished', 'This workout is already finished');
  const detail = await workoutDetail(db, w, userId);
  const def = detail?.exercises.find((e) => e.id === params.exerciseId);
  if (!detail || !def) throw new HttpError(404, 'not_found', 'Exercise is not part of this workout');
  const b = parseSave(await body(req));

  const prev = detail.last[def.id]?.weight ?? null;
  const now = nowIso();
  const logRef = '(SELECT id FROM exercise_logs WHERE workout_id = ?1 AND exercise_id = ?2)';
  await db.batch([
    db
      // The log keeps a copy of what the exercise was, so the plan can change without rewriting it.
      .prepare(`INSERT INTO exercise_logs (id, workout_id, exercise_id, weight, prev_weight, feeling, drop_weight, drop_reps, saved_at,
                  name, name_key, slot, scheme, measure, load_mode, rep_ranges)
                VALUES (?3, ?1, ?2, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
                ON CONFLICT (workout_id, exercise_id) DO UPDATE SET weight = excluded.weight, prev_weight = excluded.prev_weight,
                  feeling = excluded.feeling, drop_weight = excluded.drop_weight, drop_reps = excluded.drop_reps, saved_at = excluded.saved_at,
                  name = excluded.name, name_key = excluded.name_key, slot = excluded.slot, scheme = excluded.scheme,
                  measure = excluded.measure, load_mode = excluded.load_mode, rep_ranges = excluded.rep_ranges`)
      .bind(
        w.id, def.id, crypto.randomUUID(), b.weight, prev, b.feeling, b.dropWeight, b.dropReps, now,
        def.name, def.nameKey, def.slot, def.scheme, def.measure, def.load, JSON.stringify(def.ranges),
      ),
    db.prepare(`DELETE FROM set_logs WHERE exercise_log_id = ${logRef}`).bind(w.id, def.id),
    ...b.sets.map((s) =>
      db
        .prepare(`INSERT INTO set_logs (exercise_log_id, idx, weight, reps, distance_m, seconds) VALUES (${logRef}, ?3, ?4, ?5, ?6, ?7)`)
        .bind(w.id, def.id, s.idx, s.weight, s.reps, s.distance, s.seconds),
    ),
  ]);
  // Read back what the database now holds; the client marks the card saved from this, not from its own request.
  const logs = await logsOfWorkout(db, w.id);
  return json({ log: logs[def.id] ?? null });
});

route('POST', '/api/workouts/:id/finish', async ({ env, params, userId }) => {
  const db = env.DB;
  const w = await getWorkout(db, params.id!, userId);
  if (!w) throw new HttpError(404, 'not_found', 'Workout not found');
  if (w.status === 'active') {
    await db.prepare("UPDATE workouts SET status = 'done', finished_at = ? WHERE id = ? AND status = 'active'").bind(nowIso(), w.id).run();
  }
  const done = await getWorkout(db, w.id, userId);
  return json(await summary(db, done!, userId));
});

route('GET', '/api/workouts/:id/summary', async ({ env, params, userId }) => {
  const w = await getWorkout(env.DB, params.id!, userId);
  if (!w) throw new HttpError(404, 'not_found', 'Workout not found');
  if (w.status !== 'done') throw new HttpError(409, 'not_finished', 'This workout is still in progress');
  return json(await summary(env.DB, w, userId));
});

route('DELETE', '/api/workouts/:id', async ({ env, params, userId }) => {
  const w = await getWorkout(env.DB, params.id!, userId);
  if (!w) throw new HttpError(404, 'not_found', 'Workout not found');
  if (w.status !== 'active') throw new HttpError(409, 'finished', 'Finished workouts are kept');
  await env.DB.prepare('DELETE FROM workouts WHERE id = ?').bind(w.id).run();
  return json({ ok: true });
});

route('GET', '/api/history', async ({ env, userId }) => json(await historyFor(env.DB, userId)));

route('GET', '/api/last/:exerciseId', async ({ env, params, userId }) => {
  // Small helper for debugging progression from the browser.
  const [def] = await exercisesByIds(env.DB, [params.exerciseId!]);
  if (!def) throw new HttpError(404, 'not_found', 'No such exercise');
  return json({ last: (await lastFor(env.DB, [def], null, null, userId))[def.id] ?? null });
});

route('PUT', '/api/profile', async ({ req, env, userId }) => {
  const b = await body<{ name?: unknown; age?: unknown; height?: unknown; sex?: unknown }>(req);
  // Each field is optional and patched on its own: the profile screen saves one row at a time.
  const sets: string[] = [];
  const args: unknown[] = [];
  if ('name' in b) {
    sets.push('name = ?');
    args.push(typeof b.name === 'string' ? b.name.trim().slice(0, 40) || null : null);
  }
  if ('age' in b) {
    sets.push('age = ?');
    args.push(optNum(b.age, 120, 'age'));
  }
  if ('height' in b) {
    sets.push('height = ?');
    args.push(optNum(b.height, 260, 'height'));
  }
  if ('sex' in b) {
    if (b.sex !== null && b.sex !== 'm' && b.sex !== 'f') throw new HttpError(422, 'invalid', 'Sex is m, f or null');
    sets.push('sex = ?');
    args.push(b.sex);
  }
  if (sets.length === 0) throw new HttpError(422, 'invalid', 'Nothing to save');
  await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...args, userId).run();
  const row = await env.DB.prepare('SELECT name, age, height, sex FROM users WHERE id = ?').bind(userId).first<Profile>();
  return json(row ?? { name: null, age: null, height: null, sex: null });
});

route('GET', '/api/body', async ({ req, env, userId }) => {
  // The history page and the export want every reading; the body tab only needs the recent ones.
  const all = new URL(req.url).searchParams.get('all') === '1';
  const rows = await env.DB.prepare(
    `SELECT * FROM body_metrics WHERE user_id = ? ORDER BY measured_at DESC${all ? '' : ' LIMIT 200'}`,
  ).bind(userId).all();
  return json({ entries: rows.results, summary: await bodySummary(env.DB, userId) });
});

route('POST', '/api/body', async ({ req, env, userId }) => {
  const b = await body<Record<string, unknown>>(req);
  const values = BODY_FIELDS.map((f) => optNum(b[f], f === 'body_weight' ? 400 : 300, f.replace('_', ' ')));
  if (values.every((v) => v === null)) throw new HttpError(422, 'invalid', 'Enter at least one value');
  const measuredAt = typeof b.measuredAt === 'string' && !Number.isNaN(Date.parse(b.measuredAt)) ? new Date(b.measuredAt).toISOString() : nowIso();
  await env.DB
    .prepare(`INSERT INTO body_metrics (id, measured_at, user_id, ${BODY_FIELDS.join(', ')}) VALUES (?, ?, ?, ${BODY_FIELDS.map(() => '?').join(', ')})`)
    .bind(crypto.randomUUID(), measuredAt, userId, ...values)
    .run();
  return json({ summary: await bodySummary(env.DB, userId) }, 201);
});

const PUBLIC = new Set(['/api/health', '/api/auth/code', '/api/auth/session']);

async function requireSession(req: Request, env: Env): Promise<string> {
  const userId = await resolveSession(env.DB, req);
  if (!userId) throw new HttpError(401, 'unauthorized', 'Sign in to continue');
  return userId;
}

/** The whole API as one function of (Request, Env): the HTTP server only has to route to it. */
export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
  try {
    // An allowlist, so a route added later is protected unless someone decides otherwise.
    // Health carries no data and must answer without a session: the container's healthcheck
    // and any proxy in front of it cannot sign in.
    // A shared plan's preview is the one page someone without an account may read: the link
    // arrives in a message, opens in a browser that has never signed in, and has to show what
    // it is before asking for an email.
    const open = PUBLIC.has(url.pathname) || (req.method === 'GET' && url.pathname.startsWith('/api/shared/'));
    const userId = open ? '' : await requireSession(req, env);
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.pattern);
      if (!m) continue;
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1] ?? '')]));
      return await r.handler({ req, env, params, url, userId });
    }
    throw new HttpError(404, 'not_found', 'No such endpoint');
  } catch (e) {
    if (e instanceof HttpError) return json({ ...e.data, error: e.code, message: e.message }, e.status);
    console.error(e);
    return json({ error: 'server', message: 'Something broke on the server' }, 500);
  }
}
