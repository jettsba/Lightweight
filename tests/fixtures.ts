import { readFileSync } from 'node:fs';
import type { ExerciseDef, ExerciseLog, PastLog, Plan, SetEntry } from '../shared/types';

interface RawExercise {
  id: string; slot: string; group?: string; role: ExerciseDef['role']; en: string; ru: string; scheme: ExerciseDef['scheme'];
  sets: number; ranges: [number, number][]; load: ExerciseDef['load']; step: number; rpt?: 'pct' | 'minus5'; drop?: boolean;
  initial: number | null; distance?: number; weeks?: [number, number]; replaces?: string;
}
interface RawPlan { id: string; name: string; start_date: string; weeks: number; deload_weeks: number[]; days: { code: string; title: string; exercises: RawExercise[] }[] }

/** The real program, mapped the same way the API maps database rows. */
export function loadPlan(): Plan {
  const raw = JSON.parse(readFileSync(new URL('../data/batumi.program.json', import.meta.url), 'utf8')) as RawPlan;
  return {
    id: raw.id, name: raw.name, startDate: raw.start_date, weeks: raw.weeks, deloadWeeks: raw.deload_weeks,
    days: raw.days.map((d, i) => ({ code: d.code, title: d.title, position: i + 1 })),
    exercises: raw.days.flatMap((d) => d.exercises.map((e, i) => ({
      id: e.id, dayCode: d.code, position: i + 1, slot: e.slot, group: e.group ?? null, role: e.role, nameEn: e.en, nameRu: e.ru,
      scheme: e.scheme, sets: e.sets, ranges: e.ranges, load: e.load, step: e.step, rptRule: e.rpt ?? null, hasDrop: !!e.drop,
      initialWeight: e.initial, targetDistance: e.distance ?? null, weekFrom: e.weeks?.[0] ?? 1, weekTo: e.weeks?.[1] ?? raw.weeks,
      replaces: e.replaces ?? null,
    }))),
  };
}

export const plan = loadPlan();
export function ex(id: string): ExerciseDef {
  const e = plan.exercises.find((x) => x.id === id);
  if (!e) throw new Error(`no exercise ${id}`);
  return e;
}

export function log(weight: number | null, reps: (number | null)[], extra: Partial<ExerciseLog> = {}, weights?: (number | null)[]): ExerciseLog {
  const sets: SetEntry[] = reps.map((r, idx) => ({ idx, weight: weights?.[idx] ?? weight, reps: r, distance: null }));
  return { exerciseId: 'x', weight, prevWeight: null, feeling: 'normal', dropWeight: null, dropReps: null, sets, savedAt: '2026-10-01T10:00:00Z', ...extra };
}

export function past(l: ExerciseLog, finishedAt = '2026-09-29T10:00:00Z', week = 1): PastLog {
  return { ...l, workoutId: finishedAt, finishedAt, week };
}
