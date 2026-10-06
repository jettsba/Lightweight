import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../server/migrate';

// 0006 runs against a database shaped like production before it: Batumi with history from two
// accounts, a distance exercise among them. Nothing may be lost, and Batumi must come out as two
// static plans on the owner's account.
const SRC = new URL('../migrations/', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'lw-mig-'));
const migDir = mkdtempSync(join(tmpdir(), 'lw-mig-sql-'));
const file = join(dir, 'test.db');
let db: DatabaseSync;

const raw = JSON.parse(readFileSync(new URL('../data/batumi.program.json', import.meta.url), 'utf8')) as {
  days: { exercises: { weeks?: [number, number] }[] }[];
};
const rows = raw.days.flatMap((d) => d.exercises);

beforeAll(() => {
  const all = readdirSync(SRC).filter((f) => f.endsWith('.sql')).sort();
  for (const f of all.filter((f) => f < '0006')) copyFileSync(join(SRC, f), join(migDir, f));
  migrate(file, migDir);

  const seed = new DatabaseSync(file);
  seed.exec(`
    INSERT INTO users (id, email, created_at) VALUES ('u2', 'friend@example.com', '2026-09-30T00:00:00Z');
    INSERT INTO workouts (id, plan_id, day_code, week, started_at, finished_at, status, user_id)
      VALUES ('w1', 'batumi', 'A', 1, '2026-09-29T08:00:00Z', '2026-09-29T09:00:00Z', 'done', 'u1'),
             ('w2', 'batumi', 'B', 1, '2026-10-01T08:00:00Z', '2026-10-01T09:00:00Z', 'done', 'u2');
    INSERT INTO exercise_logs (id, workout_id, exercise_id, weight, saved_at)
      VALUES ('l1', 'w1', 'batumi.a1', 75, '2026-09-29T08:10:00Z'),
             ('l2', 'w1', 'batumi.a7', 24, '2026-09-29T08:50:00Z'),
             ('l3', 'w2', 'batumi.b1', 10, '2026-10-01T08:10:00Z');
    INSERT INTO set_logs (exercise_log_id, idx, weight, reps, distance_m)
      VALUES ('l1', 0, 75, 6, NULL), ('l1', 1, 67.5, 8, NULL), ('l1', 2, 60, 10, NULL),
             ('l2', 0, 24, NULL, 40), ('l2', 1, 24, NULL, 40),
             ('l3', 0, 10, 5, NULL);
  `);
  seed.close();

  for (const f of all) copyFileSync(join(SRC, f), join(migDir, f));
  expect(migrate(file, migDir)).toContain('0006_plan_editor.sql');
  db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON');
});

afterAll(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
  rmSync(migDir, { recursive: true, force: true });
});

const one = <T>(sql: string, ...args: (string | number)[]) => db.prepare(sql).get(...args) as T;
const count = (sql: string, ...args: (string | number)[]) => Number(one<{ n: number }>(sql, ...args).n);

describe('migration 0006', () => {
  it('loses nothing and leaves the database consistent', () => {
    expect(count('SELECT count(*) AS n FROM workouts')).toBe(2);
    expect(count('SELECT count(*) AS n FROM exercise_logs')).toBe(3);
    expect(count('SELECT count(*) AS n FROM set_logs')).toBe(6);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(one<{ integrity_check: string }>('PRAGMA integrity_check').integrity_check).toBe('ok');
  });

  it('gives every log a snapshot of what it was', () => {
    expect(count('SELECT count(*) AS n FROM exercise_logs WHERE name IS NULL OR name_key IS NULL OR measure IS NULL')).toBe(0);
    expect(one('SELECT name, name_key, slot, scheme, measure, load_mode FROM exercise_logs WHERE id = ?', 'l1')).toEqual({
      name: 'Bench press', name_key: 'bench press', slot: '1', scheme: 'rpt', measure: 'reps', load_mode: 'total',
    });
    const walk = one<{ scheme: string; measure: string; rep_ranges: string }>('SELECT scheme, measure, rep_ranges FROM exercise_logs WHERE id = ?', 'l2');
    expect(walk.scheme).toBe('double');
    expect(walk.measure).toBe('m');
    expect(JSON.parse(walk.rep_ranges)).toEqual([[40, 40]]);
    expect(one('SELECT plan_name, day_title FROM workouts WHERE id = ?', 'w1')).toEqual({ plan_name: 'Batumi Block', day_title: 'Press + quads' });
  });

  it('turns distance into metres and RPT rules into a mode and a value', () => {
    expect(count("SELECT count(*) AS n FROM plan_exercises WHERE scheme = 'distance'")).toBe(0);
    expect(one('SELECT measure, rep_ranges FROM plan_exercises WHERE id = ?', 'batumi.a7')).toEqual({ measure: 'm', rep_ranges: '[[40,40]]' });
    expect(one('SELECT rpt_mode, rpt_value FROM plan_exercises WHERE id = ?', 'batumi.a1')).toEqual({ rpt_mode: 'pct', rpt_value: 10 });
    expect(one('SELECT rpt_mode, rpt_value FROM plan_exercises WHERE id = ?', 'batumi.b1')).toEqual({ rpt_mode: 'kg', rpt_value: 5 });
  });

  it('splits Batumi into two static plans on the owner, Block 1 active', () => {
    const block1 = rows.filter((e) => (e.weeks?.[0] ?? 1) === 1).length;
    const block2 = rows.filter((e) => (e.weeks?.[1] ?? 12) >= 12).length;
    const live = (plan: string) =>
      count('SELECT count(*) AS n FROM plan_exercises e JOIN plan_days d ON d.id = e.day_id WHERE d.plan_id = ? AND e.archived_at IS NULL', plan);
    expect(live('batumi')).toBe(block1);
    expect(live('batumi2')).toBe(block2);
    expect(one('SELECT name, user_id, weeks, deload_weeks FROM plans WHERE id = ?', 'batumi')).toEqual({
      name: 'Batumi · Block 1', user_id: 'u1', weeks: 6, deload_weeks: '[]',
    });
    expect(one('SELECT name, user_id, weeks FROM plans WHERE id = ?', 'batumi2')).toEqual({ name: 'Batumi · Block 2', user_id: 'u1', weeks: 6 });
    expect(one('SELECT active_plan_id FROM users WHERE id = ?', 'u1')).toEqual({ active_plan_id: 'batumi' });
    expect(one('SELECT active_plan_id FROM users WHERE id = ?', 'u2')).toEqual({ active_plan_id: null });
  });

  it('lets Block 2 pick up Block 1 history by name instead of restarting from a start weight', () => {
    expect(one('SELECT initial_weight, name_key FROM plan_exercises WHERE id = ?', 'batumi2.a1')).toEqual({ initial_weight: null, name_key: 'bench press' });
    expect(one('SELECT name_en FROM plan_exercises WHERE id = ?', 'batumi2.a3b')).toEqual({ name_en: 'Chest-supported row, wide' });
    expect(one('SELECT superset_group FROM plan_exercises WHERE id = ?', 'batumi2.c2b')).toEqual({ superset_group: 'batumi2.c2' });
  });
});

describe('migration 0007', () => {
  it('marks Batumi equipment by its loading', () => {
    const eq = (id: string) => one<{ equipment: string | null }>('SELECT equipment FROM plan_exercises WHERE id = ?', id).equipment;
    expect(eq('batumi.a2')).toBe('plates'); // hack squat, per side
    expect(eq('batumi.a6a')).toBe('cable'); // overhead rope extension
    expect(eq('batumi.c2p')).toBe('plates'); // calf raise on the leg press
    expect(eq('batumi.a1')).toBeNull(); // bench press: a barbell
    expect(eq('batumi2.b4b')).toBe('cable'); // single-arm cable row, Block 2
  });
});

describe('migration 0009', () => {
  it('swaps the role and equipment columns without losing a row or a log', () => {
    expect(count('SELECT count(*) AS n FROM exercise_logs')).toBe(3);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(one('SELECT role, equipment FROM plan_exercises WHERE id = ?', 'batumi.a1')).toEqual({ role: 'anchor', equipment: null });
    expect(one('SELECT equipment FROM plan_exercises WHERE id = ?', 'batumi.a2')).toEqual({ equipment: 'plates' });
    expect(one('SELECT equipment FROM plan_exercises WHERE id = ?', 'batumi.a4')).toEqual({ equipment: 'dumbbells' });
    db.prepare("UPDATE plan_exercises SET role = 'warmup' WHERE id = 'batumi.a2'").run();
    expect(one('SELECT role FROM plan_exercises WHERE id = ?', 'batumi.a2')).toEqual({ role: 'warmup' });
  });
});

describe('migration 0010', () => {
  it('starts the visit history from the days already on record', () => {
    const days = (user: string) =>
      (db.prepare('SELECT day FROM user_days WHERE user_id = ? ORDER BY day').all(user) as { day: string }[]).map((r) => r.day);
    // u2 signed up on the 30th and trained on the 1st; u1 trained on the 29th.
    expect(days('u2')).toEqual(['2026-09-30', '2026-10-01']);
    expect(days('u1')).toContain('2026-09-29');
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });
});
