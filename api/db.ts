import type { Db, Row } from '../server/db.ts';
import { computeAchievements } from '../shared/achievements.ts';
import { exercisesFor, isDeload } from '../shared/program.ts';
import type {
  BodyField, BodySummary, ExerciseDef, ExerciseLog, Feeling, PastLog, Plan, SetEntry, Workout, WorkoutDetail, WorkoutSummary,
} from '../shared/types.ts';

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const BODY_FIELDS: BodyField[] = ['body_weight', 'neck', 'chest', 'arm', 'waist', 'hips', 'thigh', 'calf'];

export function nowIso(): string {
  return new Date().toISOString();
}

function toExercise(r: Row): ExerciseDef {
  return {
    id: String(r.id), dayCode: String(r.day_code), position: Number(r.position), slot: String(r.slot), group: str(r.superset_group),
    role: r.role as ExerciseDef['role'], nameEn: String(r.name_en), nameRu: String(r.name_ru), scheme: r.scheme as ExerciseDef['scheme'],
    sets: Number(r.sets), ranges: JSON.parse(String(r.rep_ranges)), load: r.load_mode as ExerciseDef['load'], step: Number(r.step),
    rptRule: (str(r.rpt_rule) as ExerciseDef['rptRule']) ?? null, hasDrop: Number(r.has_drop) === 1, initialWeight: num(r.initial_weight),
    targetDistance: num(r.target_distance), weekFrom: Number(r.week_from), weekTo: Number(r.week_to), replaces: str(r.replaces),
  };
}

export function toWorkout(r: Row): Workout {
  return {
    id: String(r.id), planId: String(r.plan_id), dayCode: String(r.day_code), week: Number(r.week), startedAt: String(r.started_at),
    finishedAt: str(r.finished_at), status: r.status as Workout['status'],
  };
}

export async function loadPlan(db: Db, planId: string): Promise<Plan | null> {
  const [p, days, exs] = await db.batch([
    db.prepare('SELECT * FROM plans WHERE id = ?').bind(planId),
    db.prepare('SELECT code, title, position FROM plan_days WHERE plan_id = ? ORDER BY position').bind(planId),
    db.prepare(`SELECT e.*, d.code AS day_code FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id
                WHERE d.plan_id = ? ORDER BY d.position, e.position`).bind(planId),
  ]);
  const row = p?.results[0] as Row | undefined;
  if (!row) return null;
  return {
    id: String(row.id), name: String(row.name), startDate: String(row.start_date), weeks: Number(row.weeks),
    deloadWeeks: JSON.parse(String(row.deload_weeks)),
    days: (days?.results ?? []).map((d) => ({ code: String((d as Row).code), title: String((d as Row).title), position: Number((d as Row).position) })),
    exercises: (exs?.results ?? []).map((r) => toExercise(r as Row)),
  };
}

export async function activePlanId(db: Db): Promise<string | null> {
  const r = await db.prepare('SELECT id FROM plans WHERE is_active = 1 ORDER BY created_at LIMIT 1').first<{ id: string }>();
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
      list.push({ idx: Number(s.idx), weight: num(s.weight), reps: num(s.reps), distance: num(s.distance_m) });
      out.set(String(s.exercise_log_id), list);
    }
  }
  return out;
}

function toLog(r: Row, sets: SetEntry[]): ExerciseLog {
  return {
    exerciseId: String(r.exercise_id), weight: num(r.weight), prevWeight: num(r.prev_weight), feeling: (str(r.feeling) as Feeling | null) ?? 'normal',
    dropWeight: num(r.drop_weight), dropReps: num(r.drop_reps), sets, savedAt: String(r.saved_at),
  };
}

export async function logsOfWorkout(db: Db, workoutId: string): Promise<Record<string, ExerciseLog>> {
  const rows = (await db.prepare('SELECT * FROM exercise_logs WHERE workout_id = ?').bind(workoutId).all<Row>()).results;
  const sets = await attachSets(db, rows);
  return Object.fromEntries(rows.map((r) => [String(r.exercise_id), toLog(r, sets.get(String(r.id)) ?? [])]));
}

/** Earlier finished logs per exercise, newest first. */
export async function historyOf(db: Db, exerciseIds: string[], excludeWorkoutId: string | null, userId: string): Promise<Record<string, PastLog[]>> {
  if (exerciseIds.length === 0) return {};
  const rows = (
    await db
      .prepare(`SELECT el.*, w.finished_at, w.week FROM exercise_logs el JOIN workouts w ON w.id = el.workout_id
                WHERE w.user_id = ? AND w.status = 'done' AND w.id != ? AND el.exercise_id IN (${exerciseIds.map(() => '?').join(',')})
                ORDER BY w.finished_at DESC`)
      .bind(userId, excludeWorkoutId ?? '', ...exerciseIds)
      .all<Row>()
  ).results;
  const sets = await attachSets(db, rows);
  const out: Record<string, PastLog[]> = {};
  for (const r of rows) {
    const past: PastLog = { ...toLog(r, sets.get(String(r.id)) ?? []), workoutId: String(r.workout_id), finishedAt: String(r.finished_at), week: Number(r.week) };
    (out[past.exerciseId] ??= []).push(past);
  }
  return out;
}

/** The log progression reads: the newest one, skipping deload weeks unless today is a deload too. */
export function pickLast(hist: PastLog[] | undefined, deloadWeeks: number[], todayIsDeload: boolean): PastLog | null {
  if (!hist || hist.length === 0) return null;
  if (todayIsDeload) return hist[0] ?? null;
  return hist.find((h) => !deloadWeeks.includes(h.week)) ?? hist[0] ?? null;
}

export async function workoutDetail(db: Db, workout: Workout, userId: string): Promise<WorkoutDetail | null> {
  const plan = await loadPlan(db, workout.planId);
  if (!plan) return null;
  const deload = isDeload(plan, workout.week);
  const exercises = exercisesFor(plan.exercises, workout.dayCode, workout.week);
  const [logs, history] = await Promise.all([
    logsOfWorkout(db, workout.id),
    historyOf(db, exercises.map((e) => e.id), workout.id, userId),
  ]);
  const last = Object.fromEntries(exercises.map((e) => [e.id, pickLast(history[e.id], plan.deloadWeeks, deload)]));
  return { workout, deload, exercises, logs, last };
}

/** Scoped by owner on purpose: a workout that belongs to someone else must read as missing,
 *  not as forbidden — otherwise the 404 and the 403 together confirm which ids exist. */
export async function getWorkout(db: Db, id: string, userId: string): Promise<Workout | null> {
  const r = await db.prepare('SELECT * FROM workouts WHERE id = ? AND user_id = ?').bind(id, userId).first<Row>();
  return r ? toWorkout(r) : null;
}

export async function summary(db: Db, workout: Workout, userId: string): Promise<WorkoutSummary | null> {
  const plan = await loadPlan(db, workout.planId);
  if (!plan) return null;
  const deload = isDeload(plan, workout.week);
  const exercises = exercisesFor(plan.exercises, workout.dayCode, workout.week);
  const [logs, history, counts] = await Promise.all([
    logsOfWorkout(db, workout.id),
    historyOf(db, exercises.map((e) => e.id), workout.id, userId),
    db
      .prepare(`SELECT (SELECT count(*) FROM exercise_logs WHERE workout_id = ?1) AS ex,
                       (SELECT count(*) FROM set_logs s JOIN exercise_logs e ON e.id = s.exercise_log_id
                          WHERE e.workout_id = ?1 AND (s.reps IS NOT NULL OR s.distance_m IS NOT NULL)) AS sets`)
      .bind(workout.id)
      .first<{ ex: number; sets: number }>(),
  ]);
  const byTime = (h: PastLog[]) => h.filter((p) => p.finishedAt < (workout.finishedAt ?? '9999'));
  const earlier = Object.fromEntries(Object.entries(history).map(([k, v]) => [k, byTime(v)]));
  const changes = exercises.flatMap((e) => {
    const l = logs[e.id];
    return l && l.prevWeight !== null && l.weight !== null && l.weight !== l.prevWeight
      ? [{ exerciseId: e.id, nameEn: e.nameEn, load: e.load, from: l.prevWeight, to: l.weight }]
      : [];
  });
  const end = workout.finishedAt ? Date.parse(workout.finishedAt) : Date.now();
  return {
    workout,
    durationSec: Math.max(0, Math.round((end - Date.parse(workout.startedAt)) / 1000)),
    achievements: computeAchievements(exercises, logs, earlier, deload),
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
