// Plans as documents: create, read, save (one transaction), duplicate, delete. docs/EDITOR.md §5–6.
import type { Db, PreparedStatement, Row } from '../server/db.ts';
import { docFromPlan, type ExerciseDoc, LETTERS, LIMITS, type PlanDoc, slotsOf, tidyGroups } from '../shared/plan.ts';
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
    e.photoId, e.rest,
  ];
}
const EX_COLS =
  'name_en, name_ru, name_key, scheme, measure, role, sets, rep_ranges, load_mode, step, rpt_mode, rpt_value, has_drop, initial_weight, equipment, tips, photo_id, rest_seconds';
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

/** A photo id the document names but the database does not hold is dropped, not an error: the
 *  upload may have failed after the id was put in, or an old draft may name a collected one. */
async function knownPhotos(db: Db, doc: PlanDoc): Promise<PlanDoc> {
  const ids = [...new Set(doc.days.flatMap((d) => d.items.map((e) => e.photoId)).filter((x): x is string => !!x))];
  if (ids.length === 0) return doc;
  const have = new Set(
    (await db.prepare(`SELECT id FROM media WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ id: string }>()).results.map((r) => r.id),
  );
  return { ...doc, days: doc.days.map((d) => ({ ...d, items: d.items.map((e) => (e.photoId && !have.has(e.photoId) ? { ...e, photoId: null } : e)) })) };
}

/** Photos no exercise points at any more. An hour's grace: an upload waits for its plan's Save. */
function collectMedia(db: Db): PreparedStatement {
  return db
    .prepare(`DELETE FROM media WHERE created_at < ? AND id NOT IN (SELECT photo_id FROM plan_exercises WHERE photo_id IS NOT NULL)`)
    .bind(new Date(Date.now() - 3_600_000).toISOString());
}

export async function createPlan(db: Db, userId: string, docIn: PlanDoc, extra: { sourcePlanId?: string } = {}): Promise<string> {
  const doc = await knownPhotos(db, docIn);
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
export async function savePlan(db: Db, userId: string, planId: string, docIn: PlanDoc): Promise<void> {
  const doc = await knownPhotos(db, docIn);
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
  stmts.push(collectMedia(db));
  await db.batch(stmts);
}

/** An independent copy on the same account. A plan's progress is its own (docs/EDITOR.md §3.2), so
 *  the copy carries no history: where an exercise was trained here, the last weight it was trained
 *  with becomes the copy's start weight, and the copy goes on from there by itself. */
export async function duplicatePlan(db: Db, userId: string, planId: string, copyName: (name: string) => string): Promise<string> {
  await ownPlan(db, planId, userId);
  const doc = await loadDoc(db, planId);
  if (!doc) throw new HttpError(404, 'not_found', 'Plan not found');
  const trained = new Map<string, number>();
  const rows = (
    await db
      .prepare(`SELECT l.exercise_id AS id, l.weight FROM exercise_logs l JOIN workouts w ON w.id = l.workout_id
                JOIN plan_exercises e ON e.id = l.exercise_id JOIN plan_days d ON d.id = e.day_id
                WHERE d.plan_id = ? AND w.status = 'done' AND l.weight IS NOT NULL ORDER BY w.finished_at DESC`)
      .bind(planId)
      .all<{ id: string; weight: number }>()
  ).results;
  for (const r of rows) if (!trained.has(r.id)) trained.set(r.id, r.weight);
  const copy: PlanDoc = {
    ...doc,
    name: copyName(doc.name).slice(0, 60),
    days: doc.days.map((d) => ({
      title: d.title,
      items: d.items.map(({ id, ...e }) => ({ ...e, initialWeight: (id ? trained.get(id) : undefined) ?? e.initialWeight })),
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
    collectMedia(db),
  ]);
}

/** An exercise's tips and photo, changed from its info sheet — mid-workout too. Nothing else about
 *  the exercise moves, so the plan, the workout and its log stay as they are. */
export async function saveInfo(
  db: Db,
  userId: string,
  exerciseId: string,
  input: { tips?: unknown; photoId?: unknown },
): Promise<{ planId: string; tips: string; photoId: string | null }> {
  const row = await db
    .prepare(`SELECT d.plan_id AS plan_id FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id JOIN plans p ON p.id = d.plan_id
              WHERE e.id = ? AND p.user_id = ? AND p.archived_at IS NULL AND e.archived_at IS NULL`)
    .bind(exerciseId, userId)
    .first<{ plan_id: string }>();
  if (!row) throw new HttpError(404, 'not_found', 'Exercise not found');
  if (typeof input.tips !== 'string') throw new HttpError(422, 'invalid', 'Tips must be text');
  const tips = input.tips.trim();
  if (tips.length > LIMITS.tips) throw new HttpError(422, 'too_long', 'Tips are too long');
  let photoId: string | null = null;
  if (typeof input.photoId === 'string' && /^[0-9a-f]{64}$/.test(input.photoId)) {
    const known = await db.prepare('SELECT 1 FROM media WHERE id = ?').bind(input.photoId).first();
    if (known) photoId = input.photoId;
  }
  await db.batch([
    db.prepare('UPDATE plan_exercises SET tips = ?, photo_id = ? WHERE id = ?').bind(tips, photoId, exerciseId),
    collectMedia(db),
  ]);
  return { planId: row.plan_id, tips, photoId };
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

// ---------------------------------------------------------------- sharing (docs/EDITOR.md §9)

/** Seven random digits, not the plan's id: easy to type on a phone's number pad, and saying
 *  nothing about how many plans exist. Private plans answer as if the code did not exist. */
function newCode(): string {
  return String(1_000_000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 9_000_000));
}

export async function publishPlan(db: Db, userId: string, planId: string, weights: boolean): Promise<string> {
  await ownPlan(db, planId, userId);
  const row = await db.prepare('SELECT share_code FROM plans WHERE id = ?').bind(planId).first<{ share_code: string | null }>();
  // The code is made once and kept through unpublish → publish, so a link already sent still works.
  let code = row?.share_code ?? null;
  for (let i = 0; !code && i < 8; i++) {
    const c = newCode();
    if (!(await db.prepare('SELECT 1 FROM plans WHERE share_code = ?').bind(c).first())) code = c;
  }
  if (!code) throw new HttpError(503, 'busy', 'Try again');
  await db.prepare('UPDATE plans SET is_public = 1, share_code = ?, share_weights = ? WHERE id = ?').bind(code, weights ? 1 : 0, planId).run();
  return code;
}

export async function unpublishPlan(db: Db, userId: string, planId: string): Promise<void> {
  await ownPlan(db, planId, userId);
  await db.prepare('UPDATE plans SET is_public = 0 WHERE id = ?').bind(planId).run();
}

interface SharedRow {
  id: string;
  user_id: string | null;
  share_weights: number;
  author: string | null;
}

async function sharedRow(db: Db, code: string): Promise<SharedRow> {
  const row = /^\d{7}$/.test(code)
    ? await db
        .prepare(`SELECT p.id, p.user_id, p.share_weights, u.name AS author FROM plans p LEFT JOIN users u ON u.id = p.user_id
                  WHERE p.share_code = ? AND p.is_public = 1 AND p.archived_at IS NULL`)
        .bind(code)
        .first<SharedRow>()
    : null;
  // Unknown, private and malformed all read the same.
  if (!row) throw new HttpError(404, 'not_found', 'No such plan');
  return row;
}

/** The plan as anyone with the code sees it: no ids, no history, start weights only when the
 *  author ticked the box, and the author's profile name if they set one — never an email. */
export async function sharedPlan(db: Db, code: string): Promise<{ doc: PlanDoc; author: string | null; weights: boolean }> {
  const row = await sharedRow(db, code);
  const doc = await loadDoc(db, row.id);
  if (!doc) throw new HttpError(404, 'not_found', 'No such plan');
  const weights = row.share_weights === 1;
  return {
    doc: {
      name: doc.name,
      description: doc.description,
      weeks: doc.weeks,
      days: doc.days.map((d) => ({
        title: d.title,
        items: d.items.map(({ id: _id, ...e }) => ({ ...e, initialWeight: weights ? e.initialWeight : null })),
      })),
    },
    author: row.author,
    weights,
  };
}

/**
 * Adds a shared plan to the caller's account as their own copy. Importing the same plan again
 * is refused with the copy's id unless `replace` is set, which updates the copy in place:
 * exercises matched by day and name keep their ids, so their history stays theirs.
 */
export async function importShared(db: Db, userId: string, code: string, replace: boolean): Promise<{ id: string; replaced: boolean }> {
  const row = await sharedRow(db, code);
  if (row.user_id === userId) throw new HttpError(409, 'own_plan', 'This is your plan', { planId: row.id });
  const { doc } = await sharedPlan(db, code);
  const existing = await db
    .prepare('SELECT id FROM plans WHERE user_id = ? AND source_plan_id = ? AND archived_at IS NULL ORDER BY created_at DESC LIMIT 1')
    .bind(userId, row.id)
    .first<{ id: string }>();
  if (existing && !replace) throw new HttpError(409, 'already_imported', 'You already have this plan', { planId: existing.id });
  if (existing) {
    const mine = await loadDoc(db, existing.id);
    const merged: PlanDoc = {
      ...doc,
      days: doc.days.map((d, di) => {
        const old = mine?.days[di];
        const left = [...(old?.items ?? [])];
        return {
          id: old?.id,
          title: d.title,
          items: d.items.map((e) => {
            const k = left.findIndex((o) => nameKey(o.name) === nameKey(e.name));
            const match = k >= 0 ? left.splice(k, 1)[0] : undefined;
            return { ...e, id: match?.id };
          }),
        };
      }),
    };
    await savePlan(db, userId, existing.id, merged);
    return { id: existing.id, replaced: true };
  }
  return { id: await createPlan(db, userId, doc, { sourcePlanId: row.id }), replaced: false };
}
