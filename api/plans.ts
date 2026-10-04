// Plans as documents: create, read, save (one transaction), duplicate, delete. docs/EDITOR.md §5–6.
import type { Db, PreparedStatement, Row } from '../server/db.ts';
import { docFromPlan, type ExerciseDoc, LETTERS, type PlanDoc, slotsOf, tidyGroups } from '../shared/plan.ts';
import { localDate, nameKey } from '../shared/program.ts';
import { loadPlan, nowIso } from './db.ts';
import { HttpError } from './http.ts';

/** Scoped by owner: someone else's plan reads as missing, like someone else's workout. */
export async function ownPlan(db: Db, planId: string, userId: string): Promise<{ id: string; name: string }> {
  const p = await db
    .prepare('SELECT id, name FROM plans WHERE id = ? AND user_id = ? AND archived_at IS NULL')
    .bind(planId, userId)
    .first<{ id: string; name: string }>();
  if (!p) throw new HttpError(404, 'not_found', 'Plan not found');
  return p;
}

export async function loadDoc(db: Db, planId: string): Promise<PlanDoc | null> {
  const plan = await loadPlan(db, planId);
  if (!plan) return null;
  const days = await db.prepare('SELECT id, code FROM plan_days WHERE plan_id = ? AND archived_at IS NULL').bind(planId).all<{ id: string; code: string }>();
  return docFromPlan(plan, Object.fromEntries(days.results.map((d) => [d.code, d.id])));
}

async function lockedByWorkout(db: Db, planId: string, userId: string): Promise<boolean> {
  return !!(await db.prepare("SELECT 1 FROM workouts WHERE user_id = ? AND plan_id = ? AND status = 'active' LIMIT 1").bind(userId, planId).first());
}

/** Superset ids are the document's; the database gets its own, one per run. */
function groupIds(items: ExerciseDoc[]): (string | null)[] {
  const ids: (string | null)[] = [];
  items.forEach((it, i) => {
    if (!it.group) ids.push(null);
    else if (items[i - 1]?.group === it.group) ids.push(ids[i - 1] ?? null);
    else ids.push(crypto.randomUUID());
  });
  return ids;
}

function exerciseValues(e: ExerciseDoc) {
  return [
    e.name, e.subtitle, nameKey(e.name), e.scheme, e.measure, e.role, e.sets, JSON.stringify(e.ranges), e.load,
    e.load === 'bodyweight' ? 0 : e.step, e.rpt?.mode ?? null, e.rpt?.value ?? null, e.hasDrop ? 1 : 0, e.initialWeight, e.equipment, e.tips,
  ];
}
const EX_COLS = 'name_en, name_ru, name_key, scheme, measure, role, sets, rep_ranges, load_mode, step, rpt_mode, rpt_value, has_drop, initial_weight, equipment, tips';
const EX_SET = EX_COLS.split(', ').map((c) => `${c} = ?`).join(', ');
const EX_MARKS = EX_COLS.split(', ').map(() => '?').join(', ');

function insertDayItems(db: Db, dayId: string, items: ExerciseDoc[]): PreparedStatement[] {
  const tidy = tidyGroups(items);
  const slots = slotsOf(tidy);
  const groups = groupIds(tidy);
  return tidy.map((e, i) =>
    db
      .prepare(`INSERT INTO plan_exercises (id, day_id, position, slot, superset_group, ${EX_COLS}) VALUES (?, ?, ?, ?, ?, ${EX_MARKS})`)
      .bind(crypto.randomUUID(), dayId, i + 1, slots[i]!, groups[i] ?? null, ...exerciseValues(e)),
  );
}

export async function createPlan(db: Db, userId: string, doc: PlanDoc, extra: { sourcePlanId?: string } = {}): Promise<string> {
  const id = crypto.randomUUID();
  const stmts: PreparedStatement[] = [
    db
      .prepare(`INSERT INTO plans (id, name, description, start_date, weeks, deload_weeks, is_active, user_id, source_plan_id)
                VALUES (?, ?, ?, ?, ?, '[]', 0, ?, ?)`)
      .bind(id, doc.name, doc.description, localDate(new Date()), doc.weeks ?? 0, userId, extra.sourcePlanId ?? null),
  ];
  doc.days.forEach((d, di) => {
    const dayId = crypto.randomUUID();
    stmts.push(db.prepare('INSERT INTO plan_days (id, plan_id, code, title, position) VALUES (?, ?, ?, ?, ?)').bind(dayId, id, LETTERS[di]!, d.title, di + 1));
    stmts.push(...insertDayItems(db, dayId, d.items));
  });
  // The first plan someone makes is the one they train.
  stmts.push(db.prepare('UPDATE users SET active_plan_id = ? WHERE id = ? AND active_plan_id IS NULL').bind(id, userId));
  await db.batch(stmts);
  return id;
}

/**
 * Replaces a plan with a document, in one transaction (docs/EDITOR.md §6). Exercises and days are
 * matched by id: kept ones are updated in place, so their history stays theirs; removed ones are
 * deleted, or archived when a log points at them. Letters follow the order; finished workouts keep
 * the letter and title they were trained under.
 */
export async function savePlan(db: Db, userId: string, planId: string, doc: PlanDoc): Promise<void> {
  await ownPlan(db, planId, userId);
  if (await lockedByWorkout(db, planId, userId)) throw new HttpError(409, 'workout_active', 'Finish or stop the workout first');

  const days = (await db.prepare('SELECT id FROM plan_days WHERE plan_id = ? AND archived_at IS NULL').bind(planId).all<{ id: string }>()).results;
  const exs = (
    await db
      .prepare(`SELECT e.id, e.day_id, EXISTS (SELECT 1 FROM exercise_logs l WHERE l.exercise_id = e.id) AS logged
                FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id
                WHERE d.plan_id = ? AND d.archived_at IS NULL AND e.archived_at IS NULL`)
      .bind(planId)
      .all<Row>()
  ).results;
  const liveDays = new Set(days.map((d) => d.id));
  const liveEx = new Map(exs.map((e) => [String(e.id), Number(e.logged) === 1]));
  const now = nowIso();

  const keptDays = new Set(doc.days.map((d) => d.id).filter((id): id is string => !!id && liveDays.has(id)));
  const keptEx = new Set(doc.days.flatMap((d) => d.items.map((e) => e.id)).filter((id): id is string => !!id && liveEx.has(id)));

  const stmts: PreparedStatement[] = [
    db.prepare('UPDATE plans SET name = ?, description = ?, weeks = ? WHERE id = ?').bind(doc.name, doc.description, doc.weeks ?? 0, planId),
    // Every letter is freed first, so the new order can take any of them (UNIQUE (plan_id, code)).
    db.prepare("UPDATE plan_days SET code = '~' || id WHERE plan_id = ? AND archived_at IS NULL").bind(planId),
  ];
  // Exercises that left the plan: gone if never trained, kept out of sight if they were.
  for (const [id, logged] of liveEx) {
    if (keptEx.has(id)) continue;
    stmts.push(
      logged
        ? db.prepare('UPDATE plan_exercises SET archived_at = ? WHERE id = ?').bind(now, id)
        : db.prepare('DELETE FROM plan_exercises WHERE id = ?').bind(id),
    );
  }
  doc.days.forEach((d, di) => {
    const dayId = d.id && keptDays.has(d.id) ? d.id : crypto.randomUUID();
    stmts.push(
      keptDays.has(dayId)
        ? db.prepare('UPDATE plan_days SET code = ?, title = ?, position = ? WHERE id = ?').bind(LETTERS[di]!, d.title, di + 1, dayId)
        : db.prepare('INSERT INTO plan_days (id, plan_id, code, title, position) VALUES (?, ?, ?, ?, ?)').bind(dayId, planId, LETTERS[di]!, d.title, di + 1),
    );
    const tidy = tidyGroups(d.items);
    const slots = slotsOf(tidy);
    const groups = groupIds(tidy);
    tidy.forEach((e, i) => {
      stmts.push(
        e.id && keptEx.has(e.id)
          ? db
              .prepare(`UPDATE plan_exercises SET day_id = ?, position = ?, slot = ?, superset_group = ?, ${EX_SET} WHERE id = ?`)
              .bind(dayId, i + 1, slots[i]!, groups[i] ?? null, ...exerciseValues(e), e.id)
          : db
              .prepare(`INSERT INTO plan_exercises (id, day_id, position, slot, superset_group, ${EX_COLS}) VALUES (?, ?, ?, ?, ?, ${EX_MARKS})`)
              .bind(crypto.randomUUID(), dayId, i + 1, slots[i]!, groups[i] ?? null, ...exerciseValues(e)),
      );
    });
  });
  // Days that left the plan: deleted when nothing of theirs is left, archived (letter freed) otherwise.
  for (const id of liveDays) {
    if (keptDays.has(id)) continue;
    stmts.push(db.prepare('DELETE FROM plan_days WHERE id = ? AND NOT EXISTS (SELECT 1 FROM plan_exercises WHERE day_id = ?)').bind(id, id));
    stmts.push(db.prepare('UPDATE plan_days SET archived_at = ? WHERE id = ?').bind(now, id));
  }
  await db.batch(stmts);
}

/** An independent copy on the same account. Start weights go only where the exercise was never
 *  trained: a trained one picks up its history by name instead of starting over. */
export async function duplicatePlan(db: Db, userId: string, planId: string, copyName: (name: string) => string): Promise<string> {
  await ownPlan(db, planId, userId);
  const doc = await loadDoc(db, planId);
  if (!doc) throw new HttpError(404, 'not_found', 'Plan not found');
  const logged = new Set(
    (
      await db
        .prepare(`SELECT DISTINCT l.exercise_id AS id FROM exercise_logs l JOIN plan_exercises e ON e.id = l.exercise_id
                  JOIN plan_days d ON d.id = e.day_id WHERE d.plan_id = ?`)
        .bind(planId)
        .all<{ id: string }>()
    ).results.map((r) => r.id),
  );
  const copy: PlanDoc = {
    ...doc,
    name: copyName(doc.name).slice(0, 60),
    days: doc.days.map((d) => ({
      title: d.title,
      items: d.items.map(({ id, ...e }) => ({ ...e, initialWeight: id && logged.has(id) ? null : e.initialWeight })),
    })),
  };
  return createPlan(db, userId, copy, { sourcePlanId: undefined });
}

/** Deleted outright when never trained; archived when workouts point at it, so the log still reads. */
export async function deletePlan(db: Db, userId: string, planId: string): Promise<void> {
  await ownPlan(db, planId, userId);
  if (await lockedByWorkout(db, planId, userId)) throw new HttpError(409, 'workout_active', 'Finish or stop the workout first');
  const trained = !!(await db.prepare('SELECT 1 FROM workouts WHERE plan_id = ? LIMIT 1').bind(planId).first());
  await db.batch([
    db.prepare('UPDATE users SET active_plan_id = NULL WHERE active_plan_id = ?').bind(planId),
    trained
      ? db.prepare('UPDATE plans SET archived_at = ? WHERE id = ?').bind(nowIso(), planId)
      : db.prepare('DELETE FROM plans WHERE id = ?').bind(planId),
  ]);
}

/** Every exercise name this person has used, in plans or logs, for the editor's suggestions. */
export async function exerciseNames(db: Db, userId: string): Promise<string[]> {
  const rows = await db
    .prepare(`SELECT e.name_en AS name FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id JOIN plans p ON p.id = d.plan_id
              WHERE p.user_id = ?
              UNION
              SELECT l.name FROM exercise_logs l JOIN workouts w ON w.id = l.workout_id WHERE w.user_id = ? AND l.name IS NOT NULL`)
    .bind(userId, userId)
    .all<{ name: string }>();
  const byKey = new Map<string, string>();
  for (const r of rows.results) if (!byKey.has(nameKey(r.name))) byKey.set(nameKey(r.name), r.name);
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}
