import type { Bootstrap, History, HistoryWorkout, Profile, SaveExerciseBody, SetEntry } from '../shared/types.ts';
import type { Db } from '../server/db.ts';
import type { Mailer } from '../server/mail.ts';
import {
  createSession, deleteAccount, endOtherSessions, endSession, me, requestCode, resolveSession,
} from './auth.ts';
import { body, HttpError, json } from './http.ts';
import {
  activePlanId, BODY_FIELDS, bodySummary, getWorkout, historyOf, loadPlan, logsOfWorkout, nowIso, pickLast, summary, toWorkout, workoutDetail,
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
    return { idx, weight: optNum(o.weight, 1000, 'set weight'), reps: optInt(o.reps, 200, 'reps'), distance: optNum(o.distance, 2000, 'distance') };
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
  const planId = await activePlanId(db);
  if (!planId) throw new HttpError(500, 'no_plan', 'No active plan in the database. Run the migrations.');
  const [plan, profile, plans, active, lastDone, done, body] = await Promise.all([
    loadPlan(db, planId),
    db.prepare('SELECT name, age, height FROM users WHERE id = ?').bind(userId).first<{ name: string | null; age: number | null; height: number | null }>(),
    db.prepare('SELECT id, name, is_active FROM plans ORDER BY created_at').all<{ id: string; name: string; is_active: number }>(),
    db.prepare("SELECT * FROM workouts WHERE user_id = ? AND status = 'active' LIMIT 1").bind(userId).first<Record<string, unknown>>(),
    db.prepare("SELECT day_code, finished_at FROM workouts WHERE user_id = ? AND status = 'done' AND plan_id = ? ORDER BY finished_at DESC LIMIT 1")
      .bind(userId, planId).first<{ day_code: string; finished_at: string }>(),
    db.prepare("SELECT count(*) AS n FROM workouts WHERE user_id = ? AND status = 'done'").bind(userId).first<{ n: number }>(),
    bodySummary(db, userId),
  ]);
  if (!plan) throw new HttpError(500, 'no_plan');
  const out: Bootstrap = {
    profile: { name: profile?.name ?? null, age: profile?.age ?? null, height: profile?.height ?? null },
    plans: plans.results.map((p) => ({ id: p.id, name: p.name, active: p.is_active === 1 })),
    plan,
    active: active ? toWorkout(active) : null,
    lastDone: lastDone ? { dayCode: lastDone.day_code, finishedAt: lastDone.finished_at } : null,
    doneCount: Number(done?.n ?? 0),
    body,
  };
  return json(out);
});

route('POST', '/api/workouts', async ({ req, env, userId }) => {
  const db = env.DB;
  const b = await body<{ dayCode?: unknown; week?: unknown }>(req);
  const planId = await activePlanId(db);
  const plan = planId ? await loadPlan(db, planId) : null;
  if (!plan) throw new HttpError(500, 'no_plan');
  if (typeof b.dayCode !== 'string' || !plan.days.some((d) => d.code === b.dayCode)) throw new HttpError(422, 'invalid', 'Unknown day');
  if (typeof b.week !== 'number' || !Number.isInteger(b.week) || b.week < 1 || b.week > plan.weeks) throw new HttpError(422, 'invalid', 'Week out of range');

  const existing = await db.prepare("SELECT * FROM workouts WHERE user_id = ? AND status = 'active' LIMIT 1").bind(userId).first<Record<string, unknown>>();
  if (existing) return json({ error: 'active_exists', message: 'A workout is already in progress', workoutId: existing.id }, 409);

  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO workouts (id, plan_id, day_code, week, started_at, status, user_id) VALUES (?, ?, ?, ?, ?, 'active', ?)")
    .bind(id, plan.id, b.dayCode, b.week, nowIso(), userId)
    .run();
  const w = await getWorkout(db, id, userId);
  return json(await workoutDetail(db, w!, userId), 201);
});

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
      .prepare(`INSERT INTO exercise_logs (id, workout_id, exercise_id, weight, prev_weight, feeling, drop_weight, drop_reps, saved_at)
                VALUES (?3, ?1, ?2, ?4, ?5, ?6, ?7, ?8, ?9)
                ON CONFLICT (workout_id, exercise_id) DO UPDATE SET weight = excluded.weight, prev_weight = excluded.prev_weight,
                  feeling = excluded.feeling, drop_weight = excluded.drop_weight, drop_reps = excluded.drop_reps, saved_at = excluded.saved_at`)
      .bind(w.id, def.id, crypto.randomUUID(), b.weight, prev, b.feeling, b.dropWeight, b.dropReps, now),
    db.prepare(`DELETE FROM set_logs WHERE exercise_log_id = ${logRef}`).bind(w.id, def.id),
    ...b.sets.map((s) =>
      db
        .prepare(`INSERT INTO set_logs (exercise_log_id, idx, weight, reps, distance_m) VALUES (${logRef}, ?3, ?4, ?5, ?6)`)
        .bind(w.id, def.id, s.idx, s.weight, s.reps, s.distance),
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

route('GET', '/api/history', async ({ env, userId }) => {
  const db = env.DB;
  const planId = await activePlanId(db);
  const plan = planId ? await loadPlan(db, planId) : null;
  const rows = (await db.prepare("SELECT * FROM workouts WHERE user_id = ? AND status = 'done' ORDER BY finished_at DESC").bind(userId).all<Record<string, unknown>>()).results;
  const workouts: HistoryWorkout[] = [];
  for (const r of rows) {
    const w = toWorkout(r);
    workouts.push({ ...w, logs: Object.values(await logsOfWorkout(db, w.id)) });
  }
  const bw = await db
    .prepare('SELECT body_weight, measured_at FROM body_metrics WHERE user_id = ? AND body_weight IS NOT NULL ORDER BY measured_at')
    .bind(userId)
    .all<{ body_weight: number; measured_at: string }>();
  const out: History = {
    workouts,
    exercises: plan?.exercises ?? [],
    bodyWeights: bw.results.map((b) => ({ value: b.body_weight, measuredAt: b.measured_at })),
  };
  return json(out);
});

route('GET', '/api/last/:exerciseId', async ({ env, params, userId }) => {
  // Small helper for debugging progression from the browser.
  const planId = await activePlanId(env.DB);
  const plan = planId ? await loadPlan(env.DB, planId) : null;
  const hist = await historyOf(env.DB, [params.exerciseId!], null, userId);
  return json({ last: pickLast(hist[params.exerciseId!], plan?.deloadWeeks ?? [], false), count: hist[params.exerciseId!]?.length ?? 0 });
});

route('PUT', '/api/profile', async ({ req, env, userId }) => {
  const b = await body<{ name?: unknown; age?: unknown; height?: unknown }>(req);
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
  if (sets.length === 0) throw new HttpError(422, 'invalid', 'Nothing to save');
  await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...args, userId).run();
  const row = await env.DB.prepare('SELECT name, age, height FROM users WHERE id = ?').bind(userId).first<Profile>();
  return json(row ?? { name: null, age: null, height: null });
});

route('GET', '/api/body', async ({ env, userId }) => {
  const rows = await env.DB.prepare('SELECT * FROM body_metrics WHERE user_id = ? ORDER BY measured_at DESC LIMIT 200').bind(userId).all();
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
    const userId = PUBLIC.has(url.pathname) ? '' : await requireSession(req, env);
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.pattern);
      if (!m) continue;
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1] ?? '')]));
      return await r.handler({ req, env, params, url, userId });
    }
    throw new HttpError(404, 'not_found', 'No such endpoint');
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
    console.error(e);
    return json({ error: 'server', message: 'Something broke on the server' }, 500);
  }
}
