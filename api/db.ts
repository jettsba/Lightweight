import type { Db, Row } from '../server/db.ts';
import { computeAchievements } from '../shared/achievements.ts';
import { exercisesFor, nameKey } from '../shared/program.ts';
import { logDef } from '../shared/stats.ts';
import type {
  BodyField, BodySummary, Equipment, ExerciseDef, ExerciseLog, Feeling, History, HistoryWorkout, LoadMode, Measure, PastLog, Plan, SetEntry, Workout,
  WorkoutDetail,
  WorkoutSummary,
} from '../shared/types.ts';

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const BODY_FIELDS: BodyField[] = ['body_weight', 'neck', 'shoulders', 'chest', 'arm', 'waist', 'hips', 'thigh', 'calf'];

export function nowIso(): string {
  return new Date().toISOString();
}

function toExercise(r: Row): ExerciseDef {
  const scheme = r.scheme === 'rpt' ? 'rpt' : 'double';
  return {
    id: String(r.id), dayCode: String(r.day_code ?? ''), position: Number(r.position), slot: String(r.slot), group: str(r.superset_group),
    role: r.role as ExerciseDef['role'], name: String(r.name_en), subtitle: String(r.name_ru ?? ''),
    nameKey: str(r.name_key) ?? nameKey(String(r.name_en)), scheme, measure: (str(r.measure) ?? 'reps') as Measure,
    sets: Number(r.sets), ranges: JSON.parse(String(r.rep_ranges)), load: r.load_mode as ExerciseDef['load'], step: Number(r.step),
    rpt: scheme === 'rpt' ? { mode: r.rpt_mode === 'kg' ? 'kg' : 'pct', value: num(r.rpt_value) ?? 10 } : null,
    hasDrop: Number(r.has_drop) === 1, initialWeight: num(r.initial_weight),
    equipment: (str(r.equipment) as Equipment | null) ?? null, tips: String(r.tips ?? ''), photoId: str(r.photo_id), rest: num(r.rest_seconds),
  };
}

export function toWorkout(r: Row): Workout {
  return {
    id: String(r.id), planId: String(r.plan_id), dayCode: String(r.day_code), week: Number(r.week), startedAt: String(r.started_at),
    finishedAt: str(r.finished_at), status: r.status as Workout['status'], planName: str(r.plan_name), dayTitle: str(r.day_title),
  };
}

/** A plan as it trains now: archived days and exercises are history's, not the program's. */
export async function loadPlan(db: Db, planId: string): Promise<Plan | null> {
  const [p, days, exs] = await db.batch([
    db.prepare('SELECT * FROM plans WHERE id = ?').bind(planId),
    db.prepare('SELECT code, title, position FROM plan_days WHERE plan_id = ? AND archived_at IS NULL ORDER BY position').bind(planId),
    db.prepare(`SELECT e.*, d.code AS day_code FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id
                WHERE d.plan_id = ? AND d.archived_at IS NULL AND e.archived_at IS NULL ORDER BY d.position, e.position`).bind(planId),
  ]);
  const row = p?.results[0] as Row | undefined;
  if (!row) return null;
  return {
    id: String(row.id), name: String(row.name), description: String(row.description ?? ''), startDate: String(row.start_date),
    weeks: Number(row.weeks),
    days: (days?.results ?? []).map((d) => ({ code: String((d as Row).code), title: String((d as Row).title), position: Number((d as Row).position) })),
    exercises: (exs?.results ?? []).map((r) => toExercise(r as Row)),
  };
}

/** Plan exercises by id from any plan, archived ones included: what old logs point at. */
export async function exercisesByIds(db: Db, ids: string[]): Promise<ExerciseDef[]> {
  const out: ExerciseDef[] = [];
  const uniq = [...new Set(ids)];
  for (let i = 0; i < uniq.length; i += 90) {
    const chunk = uniq.slice(i, i + 90);
    const rows = await db
      .prepare(`SELECT e.*, d.code AS day_code FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id
                WHERE e.id IN (${chunk.map(() => '?').join(',')}) ORDER BY d.position, e.position`)
      .bind(...chunk)
      .all<Row>();
    out.push(...rows.results.map(toExercise));
  }
  return out;
}

/** The person's active plan, if they have one that is not archived. */
export async function activePlanId(db: Db, userId: string): Promise<string | null> {
  const r = await db
    .prepare('SELECT p.id FROM users u JOIN plans p ON p.id = u.active_plan_id WHERE u.id = ? AND p.archived_at IS NULL')
    .bind(userId)
    .first<{ id: string }>();
  return r?.id ?? null;
}

/** Exercise logs (with their sets) for the given log ids. */
async function attachSets(db: Db, rows: Row[]): Promise<Map<string, SetEntry[]>> {
  const ids = rows.map((r) => String(r.id));
  const out = new Map<string, SetEntry[]>();
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    if (chunk.length === 0) continue;
    const res = await db
      .prepare(`SELECT * FROM set_logs WHERE exercise_log_id IN (${chunk.map(() => '?').join(',')}) ORDER BY idx`)
      .bind(...chunk)
      .all<Row>();
    for (const s of res.results) {
      const list = out.get(String(s.exercise_log_id)) ?? [];
      list.push({ idx: Number(s.idx), weight: num(s.weight), reps: num(s.reps), distance: num(s.distance_m), seconds: num(s.seconds) });
      out.set(String(s.exercise_log_id), list);
    }
  }
  return out;
}

function toLog(r: Row, sets: SetEntry[]): ExerciseLog {
  return {
    exerciseId: String(r.exercise_id), weight: num(r.weight), prevWeight: num(r.prev_weight), feeling: (str(r.feeling) as Feeling | null) ?? 'normal',
    dropWeight: num(r.drop_weight), dropReps: num(r.drop_reps), sets, savedAt: String(r.saved_at),
    snap: r.name === null || r.name === undefined
      ? null
      : {
          name: String(r.name), nameKey: String(r.name_key), slot: String(r.slot ?? ''), scheme: r.scheme === 'rpt' ? 'rpt' : 'double',
          measure: (str(r.measure) ?? 'reps') as Measure, load: (str(r.load_mode) ?? 'total') as LoadMode,
          ranges: r.rep_ranges ? JSON.parse(String(r.rep_ranges)) : [],
        },
  };
}

export async function logsOfWorkout(db: Db, workoutId: string): Promise<Record<string, ExerciseLog>> {
  const rows = (await db.prepare('SELECT * FROM exercise_logs WHERE workout_id = ?').bind(workoutId).all<Row>()).results;
  const sets = await attachSets(db, rows);
  return Object.fromEntries(rows.map((r) => [String(r.exercise_id), toLog(r, sets.get(String(r.id)) ?? [])]));
}

/** Two logs feed each other when they are the same lift done the same way: same name, same
 *  scheme, same measure, same load, same ranges. A heavy 6–8 day and a light 12–15 day of one lift
 *  stay apart — merging them would drag one working weight to the other's. */
export function sameWork(def: Pick<ExerciseDef, 'nameKey' | 'scheme' | 'measure' | 'load' | 'ranges'>, log: ExerciseLog): boolean {
  const s = log.snap;
  return s !== null && s.nameKey === def.nameKey && s.scheme === def.scheme && s.measure === def.measure && s.load === def.load
    && JSON.stringify(s.ranges.map((r) => [r[0], r[1]])) === JSON.stringify(def.ranges.map((r) => [r[0], r[1]]));
}

/**
 * Earlier finished logs per exercise, newest first: its own, and — with `planId` — those of the
 * same work on other days of that plan (`sameWork`), so a weight raised on day B shows up on day A.
 * Another plan never feeds in: progress is a plan's own.
 */
export async function historyOf(
  db: Db, defs: ExerciseDef[], planId: string | null, excludeWorkoutId: string | null, userId: string,
): Promise<Record<string, PastLog[]>> {
  if (defs.length === 0) return {};
  const ids = defs.map((d) => d.id);
  const keys = planId ? [...new Set(defs.map((d) => d.nameKey))] : [];
  const sibling = keys.length > 0 ? ` OR (w.plan_id = ? AND el.name_key IN (${keys.map(() => '?').join(',')}))` : '';
  const rows = (
    await db
      .prepare(`SELECT el.*, w.finished_at, w.week, w.plan_id AS w_plan, w.day_code AS w_day FROM exercise_logs el JOIN workouts w ON w.id = el.workout_id
                WHERE w.user_id = ? AND w.status = 'done' AND w.id != ?
                  AND (el.exercise_id IN (${ids.map(() => '?').join(',')})${sibling})
                ORDER BY w.finished_at DESC`)
      .bind(userId, excludeWorkoutId ?? '', ...ids, ...(keys.length > 0 ? [planId, ...keys] : []))
      .all<Row>()
  ).results;
  const sets = await attachSets(db, rows);
  const out: Record<string, PastLog[]> = {};
  for (const r of rows) {
    const past: PastLog = {
      ...toLog(r, sets.get(String(r.id)) ?? []), workoutId: String(r.workout_id), finishedAt: String(r.finished_at), week: Number(r.week),
      dayCode: String(r.w_day ?? ''),
    };
    for (const d of defs) {
      if (past.exerciseId === d.id || (String(r.w_plan) === planId && sameWork(d, past))) (out[d.id] ??= []).push(past);
    }
  }
  // One workout can hold both an exercise and its twin; on a tie its own log comes first.
  for (const [id, list] of Object.entries(out)) {
    list.sort((a, b) => (a.finishedAt === b.finishedAt ? Number(b.exerciseId === id) - Number(a.exerciseId === id) : b.finishedAt.localeCompare(a.finishedAt)));
  }
  return out;
}

/**
 * The log each card's progression reads (docs/EDITOR.md §3.2): the last log of this plan exercise
 * or of the same work on another day of `planId` (`historyOf`), else the plan's start weight, else
 * nothing. Progress is a plan's own — a new plan starts clean, and two plans that share an exercise
 * never feed each other's weights.
 */
export async function lastFor(
  db: Db, exercises: ExerciseDef[], planId: string | null, excludeWorkoutId: string | null, userId: string, own?: Record<string, PastLog[]>,
): Promise<Record<string, PastLog | null>> {
  const mine = own ?? (await historyOf(db, exercises, planId, excludeWorkoutId, userId));
  return Object.fromEntries(
    exercises.map((e) => {
      const [last, before] = mine[e.id] ?? [];
      if (!last) return [e.id, null];
      return [e.id, { ...last, earlier: before ? { weight: before.weight, feeling: before.feeling, sets: before.sets } : null }];
    }),
  );
}

export async function workoutDetail(db: Db, workout: Workout, userId: string): Promise<WorkoutDetail | null> {
  const plan = await loadPlan(db, workout.planId);
  if (!plan) return null;
  const exercises = exercisesFor(plan.exercises, workout.dayCode);
  const [logs, last] = await Promise.all([logsOfWorkout(db, workout.id), lastFor(db, exercises, workout.planId, workout.id, userId)]);
  return { workout, exercises, logs, last };
}

/** Scoped by owner on purpose: a workout that belongs to someone else must read as missing,
 *  not as forbidden — otherwise the 404 and the 403 together confirm which ids exist. */
export async function getWorkout(db: Db, id: string, userId: string): Promise<Workout | null> {
  const r = await db.prepare('SELECT * FROM workouts WHERE id = ? AND user_id = ?').bind(id, userId).first<Row>();
  return r ? toWorkout(r) : null;
}

export async function summary(db: Db, workout: Workout, userId: string): Promise<WorkoutSummary | null> {
  // Judged by what was logged, as it was logged: the plan may have changed since.
  const logs = await logsOfWorkout(db, workout.id);
  const defs = new Map((await exercisesByIds(db, Object.keys(logs))).map((e) => [e.id, e]));
  const exercises = Object.values(logs)
    .map((l) => logDef(l, defs))
    .filter((e): e is ExerciseDef => e !== null)
    .sort((a, b) => a.position - b.position);
  const [history, counts] = await Promise.all([
    historyOf(db, exercises, workout.planId, workout.id, userId),
    db
      .prepare(`SELECT (SELECT count(*) FROM exercise_logs WHERE workout_id = ?1) AS ex,
                       (SELECT count(*) FROM set_logs s JOIN exercise_logs e ON e.id = s.exercise_log_id
                          WHERE e.workout_id = ?1 AND (s.reps IS NOT NULL OR s.distance_m IS NOT NULL OR s.seconds IS NOT NULL)) AS sets`)
      .bind(workout.id)
      .first<{ ex: number; sets: number }>(),
  ]);
  const byTime = (h: PastLog[]) => h.filter((p) => p.finishedAt < (workout.finishedAt ?? '9999'));
  const earlier = Object.fromEntries(Object.entries(history).map(([k, v]) => [k, byTime(v)]));
  const changes = exercises.flatMap((e) => {
    const l = logs[e.id];
    return l && l.prevWeight !== null && l.weight !== null && l.weight !== l.prevWeight
      ? [{ exerciseId: e.id, name: e.name, load: e.load, from: l.prevWeight, to: l.weight }]
      : [];
  });
  const end = workout.finishedAt ? Date.parse(workout.finishedAt) : Date.now();
  return {
    workout,
    durationSec: Math.max(0, Math.round((end - Date.parse(workout.startedAt)) / 1000)),
    achievements: computeAchievements(exercises, logs, earlier),
    changes,
    verification: { exercises: Number(counts?.ex ?? 0), sets: Number(counts?.sets ?? 0) },
  };
}

export async function bodySummary(db: Db, userId: string): Promise<BodySummary> {
  const parts = BODY_FIELDS.map(
    (f) => `(SELECT ${f} || '|' || measured_at FROM body_metrics
             WHERE user_id = ? AND ${f} IS NOT NULL ORDER BY measured_at DESC LIMIT 1) AS ${f}`,
  );
  const r = await db.prepare(`SELECT ${parts.join(', ')}`).bind(...BODY_FIELDS.map(() => userId)).first<Row>();
  const out: BodySummary = {};
  for (const f of BODY_FIELDS) {
    const v = r?.[f];
    if (typeof v === 'string') {
      const [value, measuredAt] = v.split('|');
      out[f] = { value: Number(value), measuredAt: String(measuredAt) };
    }
  }
  return out;
}

/** Everything one person has trained, as the logs page and the profile totals read it; the admin
 *  sums it across accounts the same way (shared/stats.ts totalsOf). */
export async function historyFor(db: Db, userId: string): Promise<History> {
  const rows = (await db.prepare("SELECT * FROM workouts WHERE user_id = ? AND status = 'done' ORDER BY finished_at DESC").bind(userId).all<Row>()).results;
  const workouts: HistoryWorkout[] = [];
  for (const r of rows) {
    const w = toWorkout(r);
    workouts.push({ ...w, logs: Object.values(await logsOfWorkout(db, w.id)) });
  }
  const bw = await db
    .prepare('SELECT body_weight, measured_at FROM body_metrics WHERE user_id = ? AND body_weight IS NOT NULL ORDER BY measured_at')
    .bind(userId)
    .all<{ body_weight: number; measured_at: string }>();
  return {
    workouts,
    // What the logs point at, not the active plan: history outlives the plan it was trained on.
    exercises: await exercisesByIds(db, workouts.flatMap((w) => w.logs.map((l) => l.exerciseId))),
    bodyWeights: bw.results.map((b) => ({ value: b.body_weight, measuredAt: b.measured_at })),
  };
}
