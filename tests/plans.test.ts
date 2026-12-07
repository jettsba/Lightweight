import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPlan, deletePlan, duplicatePlan, importShared, loadDoc, publishPlan, saveInfo, savePlan, sharedPlan, unpublishPlan,
} from '../api/plans';
import { lastFor, loadPlan } from '../api/db';
import { type Db, openDatabase } from '../server/db';
import { migrate } from '../server/migrate';
import { canLink, link, move, removeAt, unlink } from '../src/lib/planEdit';
import { blankExercise, type ExerciseDoc, type PlanDoc, slotsOf, validatePlan } from '../shared/plan';

const dir = mkdtempSync(join(tmpdir(), 'lw-plans-'));
const file = join(dir, 'test.db');
let db: Db;

beforeAll(async () => {
  migrate(file, new URL('../migrations/', import.meta.url).pathname);
  db = openDatabase(file);
  await db.prepare("INSERT INTO users (id, email, created_at) VALUES ('me', 'me@example.com', '2026-10-01T00:00:00Z')").run();
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ex = (name: string, extra: Partial<ExerciseDoc> = {}): ExerciseDoc => ({ ...blankExercise(), name, ...extra });
const doc = (): PlanDoc => ({
  name: 'Upper / lower',
  description: 'Four days',
  weeks: 8,
  days: [
    { title: 'Upper', items: [ex('Bench press', { scheme: 'rpt', sets: 3, ranges: [[4, 6], [6, 8], [8, 10]], rpt: { mode: 'pct', value: 10 }, initialWeight: 80, rest: 180 }), ex('Row')] },
    { title: 'Lower', items: [ex('Squat', { initialWeight: 100 }), ex('Leg curl', { group: 'g' }), ex('Calf raise', { group: 'g' })] },
    { title: 'Arms', items: [ex('Curl')] },
  ],
});

async function train(planId: string, dayCode: string, exerciseId: string, status: 'done' | 'active' = 'done', weight = 80) {
  const w = crypto.randomUUID();
  await db
    .prepare('INSERT INTO workouts (id, plan_id, day_code, week, started_at, finished_at, status, user_id, day_title) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)')
    .bind(w, planId, dayCode, '2026-10-02T08:00:00Z', status === 'done' ? '2026-10-02T09:00:00Z' : null, status, 'me', `day ${dayCode}`)
    .run();
  await db
    .prepare('INSERT INTO exercise_logs (id, workout_id, exercise_id, weight, saved_at) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), w, exerciseId, weight, '2026-10-02T08:10:00Z')
    .run();
  return w;
}

describe('the plan document', () => {
  it('numbers supersets with letters and everything else in order', () => {
    expect(slotsOf([{ group: null }, { group: 'a' }, { group: 'a' }, { group: null }, { group: 'b' }, { group: 'b' }, { group: 'b' }])).toEqual(['1', '2a', '2b', '3', '4a', '4b', '4c']);
  });
  it('accepts a good plan and names every problem in a bad one', () => {
    expect(validatePlan(doc())).toEqual([]);
    const bad = doc();
    bad.name = ' ';
    bad.days[0]!.items[0]!.sets = 1;
    bad.days[1]!.items.push(ex('Abs', { group: 'g' }), ex('Neck', { group: 'g' }));
    bad.days[2]!.items = [];
    expect(validatePlan(bad).map((i) => `${i.path} ${i.code}`)).toEqual([
      'name required',
      'days.0.items.0.sets rpt_sets',
      'days.1.items.1 superset',
      'days.2.items empty_day',
    ]);
  });
  it('takes 0–0 as "to failure" and still refuses a half-open range', () => {
    const d = doc();
    d.days[0]!.items[1]!.ranges = [[0, 0]];
    expect(validatePlan(d)).toEqual([]);
    d.days[0]!.items[1]!.ranges = [[0, 8]];
    expect(validatePlan(d).map((i) => `${i.path} ${i.code}`)).toEqual(['days.0.items.1.ranges.0 range']);
  });
});

describe('saving a plan', () => {
  it('creates a plan that reads back as the same document, and makes the first one active', async () => {
    const id = await createPlan(db, 'me', doc());
    const back = await loadDoc(db, id);
    expect(back?.days.map((d) => d.items.map((e) => e.name))).toEqual([['Bench press', 'Row'], ['Squat', 'Leg curl', 'Calf raise'], ['Curl']]);
    expect(back?.days[0]!.items[0]!.rpt).toEqual({ mode: 'pct', value: 10 });
    expect(back?.days[0]!.items.map((e) => e.rest)).toEqual([180, null]);
    expect(await db.prepare("SELECT active_plan_id AS a FROM users WHERE id = 'me'").first()).toEqual({ a: id });
    const slots = await db.prepare(`SELECT e.slot FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id WHERE d.plan_id = ? AND d.code = 'B' ORDER BY e.position`).bind(id).all();
    expect(slots.results.map((r) => r.slot)).toEqual(['1', '2a', '2b']);
  });

  it('keeps ids (and so history) through a rename, archives a trained exercise it drops, re-letters days but not workouts', async () => {
    const id = await createPlan(db, 'me', doc());
    const before = (await loadDoc(db, id))!;
    const bench = before.days[0]!.items[0]!;
    const row = before.days[0]!.items[1]!;
    const curl = before.days[2]!.items[0]!;
    await train(id, 'A', row.id!);
    const w = await train(id, 'C', curl.id!);

    const next = structuredClone(before);
    next.days[0]!.items[0]!.name = 'Bench press, paused';
    next.days[0]!.items.splice(1, 1); // row: trained → archived
    next.days.splice(1, 1); // Lower goes, Arms becomes B
    await savePlan(db, 'me', id, next);

    const after = (await loadDoc(db, id))!;
    expect(after.days.map((d) => d.title)).toEqual(['Upper', 'Arms']);
    expect(after.days[0]!.items.map((e) => [e.id, e.name])).toEqual([[bench.id, 'Bench press, paused']]);
    expect(await db.prepare('SELECT archived_at IS NOT NULL AS a FROM plan_exercises WHERE id = ?').bind(row.id!).first()).toEqual({ a: 1 });
    expect(await db.prepare("SELECT code FROM plan_days WHERE plan_id = ? AND title = 'Arms'").bind(id).first()).toEqual({ code: 'B' });
    expect(await db.prepare('SELECT day_code, day_title FROM workouts WHERE id = ?').bind(w).first()).toEqual({ day_code: 'C', day_title: 'day C' });
    // The dropped, never-trained Lower day is gone with its exercises.
    expect(await db.prepare("SELECT count(*) AS n FROM plan_days WHERE plan_id = ? AND title = 'Lower'").bind(id).first()).toEqual({ n: 0 });
  });

  it('turns days around without tripping over the letters', async () => {
    const id = await createPlan(db, 'me', doc());
    const d = (await loadDoc(db, id))!;
    d.days.reverse();
    await savePlan(db, 'me', id, d);
    expect((await loadDoc(db, id))!.days.map((x) => x.title)).toEqual(['Arms', 'Lower', 'Upper']);
  });

  it('refuses while a workout on the plan is running', async () => {
    const id = await createPlan(db, 'me', doc());
    const d = (await loadDoc(db, id))!;
    await train(id, 'A', d.days[0]!.items[0]!.id!, 'active');
    await expect(savePlan(db, 'me', id, d)).rejects.toMatchObject({ status: 409, code: 'workout_active' });
    await db.prepare("DELETE FROM workouts WHERE status = 'active'").run();
  });

  it('is invisible to someone else', async () => {
    const id = await createPlan(db, 'me', doc());
    await expect(savePlan(db, 'stranger', id, doc())).rejects.toMatchObject({ status: 404 });
  });
});

describe('the same work on two days', () => {
  /** A finished workout with one log that carries its snapshot, as the app saves it. */
  async function log(planId: string, dayCode: string, e: { id: string; name: string; nameKey: string; scheme: string; measure: string; load: string; ranges: unknown }, weight: number, at: string) {
    const w = crypto.randomUUID();
    await db
      .prepare('INSERT INTO workouts (id, plan_id, day_code, week, started_at, finished_at, status, user_id) VALUES (?, ?, ?, 1, ?, ?, ?, ?)')
      .bind(w, planId, dayCode, at, at, 'done', 'me')
      .run();
    await db
      .prepare(`INSERT INTO exercise_logs (id, workout_id, exercise_id, weight, saved_at, name, name_key, slot, scheme, measure, load_mode, rep_ranges)
                VALUES (?, ?, ?, ?, ?, ?, ?, '1', ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), w, e.id, weight, at, e.name, e.nameKey, e.scheme, e.measure, e.load, JSON.stringify(e.ranges))
      .run();
  }

  it('a weight raised on day B is last time on day A; another range, another plan or another lift stay apart', async () => {
    const two: PlanDoc = {
      name: 'Glutes', description: '', weeks: 0,
      days: [
        { title: 'A', items: [ex('Glute bridge', { ranges: [[8, 12]] }), ex('Cable kickback', { ranges: [[12, 15]] })] },
        { title: 'B', items: [ex('glute  bridge', { ranges: [[8, 12]] }), ex('Cable kickback', { ranges: [[6, 8]] })] },
      ],
    };
    const id = await createPlan(db, 'me', two);
    const other = await createPlan(db, 'me', two);
    const plan = (await loadPlan(db, id))!;
    const [bridgeA, kickA, bridgeB, kickB] = plan.exercises;
    const otherB = (await loadPlan(db, other))!.exercises[2]!;
    await log(id, 'A', bridgeA!, 10, '2026-10-01T09:00:00Z');
    await log(id, 'A', kickA!, 20, '2026-10-01T09:00:00Z');
    await log(id, 'B', bridgeB!, 15, '2026-10-03T09:00:00Z');
    await log(id, 'B', kickB!, 40, '2026-10-03T09:00:00Z');
    await log(other, 'B', otherB, 50, '2026-10-05T09:00:00Z');

    const last = await lastFor(db, plan.exercises, id, null, 'me');
    expect([last[bridgeA!.id]?.weight, last[bridgeA!.id]?.dayCode]).toEqual([15, 'B']); // twin on B, newer
    expect(last[kickA!.id]?.weight).toBe(20); // 12–15 is not 6–8: its own
    expect(last[kickB!.id]?.weight).toBe(40);
    // Without a plan only the exercise's own log counts.
    expect((await lastFor(db, [bridgeA!], null, null, 'me'))[bridgeA!.id]?.weight).toBe(10);
    // A copy of the plan starts both bridges at the synced weight.
    const copy = (await loadDoc(db, await duplicatePlan(db, 'me', id, (n) => `${n} 2`)))!;
    expect(copy.days.map((d) => d.items[0]!.initialWeight)).toEqual([15, 15]);
  });
});

describe('copies and deletes', () => {
  it('a copy starts a trained exercise at its last weight and leaves the rest as written', async () => {
    const id = await createPlan(db, 'me', doc());
    const d = (await loadDoc(db, id))!;
    await train(id, 'A', d.days[0]!.items[0]!.id!, 'done', 95);
    const copy = (await loadDoc(db, await duplicatePlan(db, 'me', id, (n) => `${n} 2`)))!;
    expect(copy.name).toBe('Upper / lower 2');
    expect(copy.days[0]!.items[0]!.initialWeight).toBe(95); // bench: trained, carries its last weight
    expect(copy.days[1]!.items[0]!.initialWeight).toBe(100); // squat: not yet
  });

  it('deletes an untrained plan and archives a trained one, clearing it as active', async () => {
    const fresh = await createPlan(db, 'me', doc());
    await deletePlan(db, 'me', fresh);
    expect(await db.prepare('SELECT 1 AS x FROM plans WHERE id = ?').bind(fresh).first()).toBeNull();

    const used = await createPlan(db, 'me', doc());
    await db.prepare("UPDATE users SET active_plan_id = ? WHERE id = 'me'").bind(used).run();
    await train(used, 'A', (await loadDoc(db, used))!.days[0]!.items[0]!.id!);
    await deletePlan(db, 'me', used);
    expect(await db.prepare('SELECT archived_at IS NOT NULL AS a FROM plans WHERE id = ?').bind(used).first()).toEqual({ a: 1 });
    expect(await db.prepare("SELECT active_plan_id AS a FROM users WHERE id = 'me'").first()).toEqual({ a: null });
  });
});

describe('editor moves', () => {
  const names = (items: ExerciseDoc[]) => items.map((e) => (e.group ? `${e.name}*${e.group}` : e.name)).join(' ');
  const day = () => [ex('A'), ex('B', { group: 'g' }), ex('C', { group: 'g' }), ex('D')];

  it('a single exercise jumps over a whole superset', () => {
    expect(names(move(day(), 0, 1))).toBe('B*g C*g A D');
    expect(names(move(day(), 3, -1))).toBe('A D B*g C*g');
  });
  it('inside a superset it swaps; at its edge the superset moves as one', () => {
    expect(names(move(day(), 1, 1))).toBe('A C*g B*g D');
    expect(names(move(day(), 1, -1))).toBe('B*g C*g A D');
    expect(move(day(), 0, -1)).toEqual(day());
  });
  it('links up to three and splits cleanly', () => {
    const three = link(day(), 2);
    expect(names(three)).toBe('A B*g C*g D*g');
    expect(canLink(three, 0)).toBe(false);
    const split = unlink(three, 1);
    expect(names(split)).toMatch(/^A B C\*(\w+) D\*\1$/);
    expect(names(removeAt(day(), 1))).toBe('A C D');
  });
});

describe('sharing', () => {
  it('publishes under a 7-digit code that survives unpublishing, and hides private plans', async () => {
    const id = await createPlan(db, 'me', doc());
    const code = await publishPlan(db, 'me', id, false);
    expect(code).toMatch(/^\d{7}$/);
    const seen = await sharedPlan(db, code);
    expect(seen.doc.days[1]!.items[0]!.initialWeight).toBeNull(); // start weights stay home
    expect(JSON.stringify(seen.doc)).not.toContain(id);
    await unpublishPlan(db, 'me', id);
    await expect(sharedPlan(db, code)).rejects.toMatchObject({ status: 404 });
    await expect(sharedPlan(db, '0000000')).rejects.toMatchObject({ status: 404 });
    expect(await publishPlan(db, 'me', id, true)).toBe(code);
    expect((await sharedPlan(db, code)).doc.days[1]!.items[0]!.initialWeight).toBe(100);
  });

  it('imports a copy, refuses a second one, and updates the copy in place on request', async () => {
    await db.prepare("INSERT INTO users (id, email, created_at) VALUES ('friend', 'friend@example.com', '2026-10-01T00:00:00Z')").run();
    const id = await createPlan(db, 'me', doc());
    const code = await publishPlan(db, 'me', id, false);
    await expect(importShared(db, 'me', code, false)).rejects.toMatchObject({ status: 409, code: 'own_plan' });

    const first = await importShared(db, 'friend', code, false);
    const copy = (await loadDoc(db, first.id))!;
    expect(copy.name).toBe('Upper / lower');
    await expect(importShared(db, 'friend', code, false)).rejects.toMatchObject({ status: 409, code: 'already_imported', data: { planId: first.id } });

    const original = (await loadDoc(db, id))!;
    original.days[0]!.items.push(ex('Dips'));
    await savePlan(db, 'me', id, original);
    const again = await importShared(db, 'friend', code, true);
    expect(again).toEqual({ id: first.id, replaced: true });
    const updated = (await loadDoc(db, first.id))!;
    expect(updated.days[0]!.items.map((e) => e.name)).toEqual(['Bench press', 'Row', 'Dips']);
    expect(updated.days[0]!.items[0]!.id).toBe(copy.days[0]!.items[0]!.id); // bench keeps its history
  });
});

describe('photos', () => {
  const put = (id: string, hoursAgo: number) =>
    db
      .prepare("INSERT INTO media (id, user_id, mime, bytes, data, created_at) VALUES (?, 'me', 'image/jpeg', 3, ?, ?)")
      .bind(id, new Uint8Array([0xff, 0xd8, 0xff]), new Date(Date.now() - hoursAgo * 3_600_000).toISOString())
      .run();

  it('keeps photos a plan points at, drops unknown ids, and collects old orphans on save', async () => {
    const used = 'a'.repeat(64);
    const orphan = 'b'.repeat(64);
    const fresh = 'c'.repeat(64);
    await put(used, 5);
    await put(orphan, 5);
    await put(fresh, 0); // just uploaded, its plan not saved yet
    const d = doc();
    d.days[0]!.items[0]!.photoId = used;
    d.days[0]!.items[1]!.photoId = 'd'.repeat(64); // never uploaded
    const id = await createPlan(db, 'me', d);
    const back = (await loadDoc(db, id))!;
    expect(back.days[0]!.items.map((e) => e.photoId)).toEqual([used, null]);
    await savePlan(db, 'me', id, back);
    const left = (await db.prepare('SELECT id FROM media ORDER BY id').all<{ id: string }>()).results.map((r) => r.id);
    expect(left).toContain(used);
    expect(left).toContain(fresh);
    expect(left).not.toContain(orphan);
  });

  it('edits only the tips and the photo of an exercise, mid-workout, and only for its owner', async () => {
    const photo = 'e'.repeat(64);
    await put(photo, 0);
    await db.prepare("INSERT OR IGNORE INTO users (id, email, created_at) VALUES ('them', 'them@example.com', '2026-10-01T00:00:00Z')").run();
    const id = await createPlan(db, 'me', doc());
    const before = (await loadDoc(db, id))!;
    const bench = before.days[0]!.items[0]!;
    await train(id, 'A', bench.id!, 'active');
    const r = await saveInfo(db, 'me', bench.id!, { tips: '  Pause at the chest  ', photoId: photo });
    expect(r).toEqual({ planId: id, tips: 'Pause at the chest', photoId: photo });
    const after = (await loadDoc(db, id))!;
    expect(after.days[0]!.items[0]).toEqual({ ...bench, tips: 'Pause at the chest', photoId: photo });
    expect((await saveInfo(db, 'me', bench.id!, { tips: '', photoId: 'f'.repeat(64) })).photoId).toBeNull();
    await expect(saveInfo(db, 'them', bench.id!, { tips: 'x', photoId: null })).rejects.toMatchObject({ status: 404 });
    await expect(saveInfo(db, 'me', bench.id!, { tips: 'x'.repeat(501), photoId: null })).rejects.toMatchObject({ status: 422 });
  });
});
