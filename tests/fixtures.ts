import { readFileSync } from 'node:fs';
import { nameKey } from '../shared/program';
import type { ExerciseDef, ExerciseLog, PastLog, Plan, SetEntry } from '../shared/types';

interface RawExercise {
  id: string; slot: string; group?: string; role: ExerciseDef['role']; en: string; ru: string; scheme: 'rpt' | 'double' | 'distance';
  sets: number; ranges: [number, number][]; load: ExerciseDef['load']; step: number; rpt?: 'pct' | 'minus5'; drop?: boolean;
  initial: number | null; distance?: number; weeks?: [number, number]; replaces?: string;
}
interface RawPlan { id: string; name: string; start_date: string; weeks: number; deload_weeks: number[]; days: { code: string; title: string; exercises: RawExercise[] }[] }

/** The real program as migration 0006 leaves it: Block 1 (what weeks 1–6 train), static, with
 *  distance as double progression in metres and RPT rules as a mode and a value. */
export function loadPlan(): Plan {
  const raw = JSON.parse(readFileSync(new URL('../data/batumi.program.json', import.meta.url), 'utf8')) as RawPlan;
  return {
    id: raw.id, name: raw.name, description: '', startDate: raw.start_date, weeks: 6,
    days: raw.days.map((d, i) => ({ code: d.code, title: d.title, position: i + 1 })),
    exercises: raw.days.flatMap((d) =>
      d.exercises.filter((e) => (e.weeks?.[0] ?? 1) === 1).map((e, i): ExerciseDef => ({
        id: e.id, dayCode: d.code, position: i + 1, slot: e.slot, group: e.group ?? null, role: e.role,
        name: e.en, subtitle: e.ru, nameKey: nameKey(e.en),
        scheme: e.scheme === 'rpt' ? 'rpt' : 'double', measure: e.scheme === 'distance' ? 'm' : 'reps',
        sets: e.sets, ranges: e.scheme === 'distance' ? [[e.distance ?? 0, e.distance ?? 0]] : e.ranges, load: e.load, step: e.step,
        rpt: e.rpt === 'minus5' ? { mode: 'kg', value: 5 } : e.rpt === 'pct' ? { mode: 'pct', value: 10 } : null,
        hasDrop: !!e.drop, initialWeight: e.initial, equipment: null, tips: '', photoId: null, rest: null,
      }))),
  };
}

/** Every RPT exercise of the raw program with its old hard-coded rule, for the equivalence test. */
export function rawRpt(): { id: string; step: number; rule: 'pct' | 'minus5'; sets: number }[] {
  const raw = JSON.parse(readFileSync(new URL('../data/batumi.program.json', import.meta.url), 'utf8')) as RawPlan;
  return raw.days.flatMap((d) => d.exercises.filter((e) => e.scheme === 'rpt').map((e) => ({ id: e.id, step: e.step, rule: e.rpt ?? 'pct', sets: e.sets })));
}

export const plan = loadPlan();
export function ex(id: string): ExerciseDef {
  const e = plan.exercises.find((x) => x.id === id);
  if (!e) throw new Error(`no exercise ${id}`);
  return e;
}

export function log(weight: number | null, reps: (number | null)[], extra: Partial<ExerciseLog> = {}, weights?: (number | null)[]): ExerciseLog {
  const sets: SetEntry[] = reps.map((r, idx) => ({ idx, weight: weights?.[idx] ?? weight, reps: r, distance: null, seconds: null }));
  return { exerciseId: 'x', weight, prevWeight: null, feeling: 'normal', dropWeight: null, dropReps: null, sets, savedAt: '2026-10-01T10:00:00Z', snap: null, ...extra };
}

export function past(l: ExerciseLog, finishedAt = '2026-09-29T10:00:00Z', week = 1, dayCode = 'A'): PastLog {
  return { ...l, workoutId: finishedAt, finishedAt, week, dayCode };
}
