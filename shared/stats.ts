import { volumeOf } from './progression.ts';
import type { ExerciseDef, ExerciseLog, History, HistoryWorkout } from './types.ts';

/** The exercise as it was when this log was saved: the plan row for what never changes meaning
 *  (role, step, back-off), the log's own snapshot for everything it printed. A log whose plan row is
 *  gone still reads, from the snapshot alone. */
export function logDef(l: ExerciseLog, defs: Map<string, ExerciseDef>): ExerciseDef | null {
  const d = defs.get(l.exerciseId);
  const s = l.snap;
  if (!s) return d ?? null;
  return {
    id: l.exerciseId, dayCode: d?.dayCode ?? '', position: d?.position ?? 0, group: d?.group ?? null, role: d?.role ?? 'base',
    subtitle: d?.subtitle ?? '', sets: d?.sets ?? Math.max(1, s.ranges.length), step: d?.step ?? 2.5,
    rpt: d?.rpt ?? (s.scheme === 'rpt' ? { mode: 'pct', value: 10 } : null), hasDrop: d?.hasDrop ?? false,
    initialWeight: d?.initialWeight ?? null, equipment: d?.equipment ?? null, tips: d?.tips ?? '', photoId: d?.photoId ?? null, rest: d?.rest ?? null,
    name: s.name, nameKey: s.nameKey, slot: s.slot, scheme: s.scheme, measure: s.measure, load: s.load, ranges: s.ranges,
  };
}

/** Body weight as it stood when a session was logged: loads that carry the body — pull-ups,
 *  dips — are only worth what the body weighed at the time. */
export function bodyWeightAt(h: Pick<History, 'bodyWeights'>, iso: string): number | null {
  let v: number | null = null;
  for (const b of h.bodyWeights) if (b.measuredAt <= iso) v = b.value;
  return v ?? h.bodyWeights[0]?.value ?? null;
}

export function workoutVolume(h: Pick<History, 'bodyWeights'>, w: HistoryWorkout, defs: Map<string, ExerciseDef>): number {
  const bw = bodyWeightAt(h, w.finishedAt ?? w.startedAt);
  return w.logs.reduce((sum, l) => {
    const def = logDef(l, defs);
    return def ? sum + volumeOf(def, l, bw) : sum;
  }, 0);
}

export interface Totals {
  workouts: number;
  sets: number;
  /** Seconds. */
  trained: number;
  /** Kilograms. */
  volume: number;
}

/** The four numbers worth looking at after a block. Counted the same way everywhere. */
export function totalsOf(h: History): Totals {
  const defs = new Map(h.exercises.map((e) => [e.id, e]));
  let sets = 0;
  let trained = 0;
  let volume = 0;
  for (const w of h.workouts) {
    for (const l of w.logs) sets += l.sets.filter((s) => s.reps !== null || s.distance !== null || s.seconds !== null).length;
    if (w.finishedAt) trained += (Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 1000;
    volume += workoutVolume(h, w, defs);
  }
  return { workouts: h.workouts.length, sets, trained, volume };
}
