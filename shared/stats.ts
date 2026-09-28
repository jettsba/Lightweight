import { volumeOf } from './progression.ts';
import type { ExerciseDef, History, HistoryWorkout } from './types.ts';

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
    const def = defs.get(l.exerciseId);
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
    for (const l of w.logs) sets += l.sets.filter((s) => s.reps !== null || s.distance !== null).length;
    if (w.finishedAt) trained += (Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 1000;
    volume += workoutVolume(h, w, defs);
  }
  return { workouts: h.workouts.length, sets, trained, volume };
}
