// Progression rules taken from the Batumi program itself (rules tab), plus the
// author's feeling marks: Light (old 🟢) backs a topped range, Heavy (old 🔴) holds it once.
import { rangeFor, toFailure } from './program.ts';
import type { ExerciseDef, ExerciseLog, PastLog, SetEntry } from './types.ts';

export type SetStatus = 'top' | 'in' | 'low';

export type Suggestion =
  | { kind: 'first'; weight: number | null }
  | { kind: 'go_up'; weight: number; from: number; why: 'all_top' | 'light' | 'both' | 'heavy_twice' }
  | { kind: 'too_heavy'; weight: number; from: number }
  | { kind: 'hold'; weight: number | null; why: 'heavy' | 'chase' }
  | { kind: 'harder'; weight: null };

/** Rounds to the equipment step and strips float noise (67.49999 → 67.5). */
export function roundTo(n: number, step: number): number {
  const v = step > 0 ? Math.round(n / step) * step : n;
  return Math.round(v * 100) / 100;
}

export function usesWeight(def: ExerciseDef): boolean {
  return def.load !== 'bodyweight';
}

/** Per-set working weights. RPT backs off from the top set by its rule; every other scheme repeats one weight. */
export function setWeights(def: ExerciseDef, weight: number | null): (number | null)[] {
  const n = def.sets;
  if (!usesWeight(def) || weight === null) return Array.from({ length: n }, () => null);
  if (def.scheme !== 'rpt' || !def.rpt) return Array.from({ length: n }, () => weight);
  const { mode, value } = def.rpt;
  return Array.from({ length: n }, (_, i) => {
    if (i === 0) return weight;
    if (mode === 'kg') return Math.max(0, roundTo(weight - value * i, 0.5));
    return Math.max(0, roundTo(weight * (1 - (value / 100) * i), def.step));
  });
}

/** What the set counter holds for this exercise: reps, metres or seconds. */
export function setValue(def: Pick<ExerciseDef, 'measure'>, s: SetEntry | undefined): number | null {
  if (!s) return null;
  return def.measure === 'm' ? s.distance : def.measure === 's' ? s.seconds : s.reps;
}

export function evaluateSet(def: ExerciseDef, idx: number, value: number | null): SetStatus | null {
  if (value === null || Number.isNaN(value)) return null;
  const range = rangeFor(def, idx);
  // Taken to failure: whatever came out is what the set had, neither topped nor short. The weight
  // then moves on the Light / Heavy mark alone, never on its own.
  if (toFailure(range)) return null;
  const [lo, hi] = range;
  if (value >= hi) return 'top';
  if (value < lo) return 'low';
  return 'in';
}

function statuses(def: ExerciseDef, log: Pick<ExerciseLog, 'sets'>): (SetStatus | null)[] {
  return [...log.sets].sort((a, b) => a.idx - b.idx).map((s) => evaluateSet(def, s.idx, setValue(def, s)));
}

export function allTop(def: ExerciseDef, log: Pick<ExerciseLog, 'sets'>): boolean {
  const st = statuses(def, log);
  return st.length > 0 && st.every((s) => s === 'top');
}

export function totalReps(log: Pick<ExerciseLog, 'sets'>): number {
  return log.sets.reduce((sum, s) => sum + (s.reps ?? 0), 0);
}

/** "Сбрасываешь ≈ 30% веса": nearest step, and on a tie the lighter one, since the drop set goes to failure. */
export function dropWeight(def: ExerciseDef, weight: number | null): number | null {
  if (weight === null || !usesWeight(def)) return null;
  const step = def.step || 0.5;
  return Math.max(0, Math.round(Math.ceil((weight * 0.7) / step - 0.5) * step * 100) / 100);
}

/**
 * What the card should suggest today, given the last log the rules read.
 * The weight in a suggestion is the default for the weight field except for
 * `go_up` / `too_heavy`, where the default stays at the old weight and the
 * suggestion is offered as a one-tap change.
 */
export function suggest(def: ExerciseDef, last: PastLog | ExerciseLog | null): Suggestion {
  const lastWeight = last?.weight ?? null;
  if (!last || last.sets.length === 0) return { kind: 'first', weight: usesWeight(def) ? (lastWeight ?? def.initialWeight) : null };

  const st = statuses(def, last);
  const top = st.length > 0 && st.every((s) => s === 'top');
  const firstLow = st[0] === 'low';
  const light = last.feeling === 'light';
  const heavy = last.feeling === 'heavy';

  if (!usesWeight(def)) {
    return top ? { kind: 'harder', weight: null } : { kind: 'hold', weight: null, why: heavy ? 'heavy' : 'chase' };
  }
  if (lastWeight === null) return { kind: 'first', weight: def.initialWeight };

  if (firstLow) {
    // "Первый подход ниже нижней границы → вес тяжёлый, снимай 5–10%." RPT: "−2,5 кг".
    const cut = def.scheme === 'rpt' ? lastWeight - def.step : Math.min(roundTo(lastWeight * 0.925, def.step), lastWeight - def.step);
    return { kind: 'too_heavy', weight: Math.max(0, roundTo(cut, def.step)), from: lastWeight };
  }

  const reached = reachedTop(def, st);
  // Sets taken to failure have no range to top, so on them the Light mark is the only signal left.
  const unranged = def.scheme === 'rpt' ? st[0] === null : st.every((s) => s === null);

  if (heavy) {
    // Heavy holds a topped weight once, not for good: topping it again at the same weight goes up,
    // heavy or not. A weight that was too much shows itself as a short first set and comes back down.
    const earlier = 'earlier' in last ? last.earlier : null;
    const again = reached && earlier != null && earlier.weight === lastWeight && reachedTop(def, statuses(def, earlier));
    if (!again) return { kind: 'hold', weight: lastWeight, why: 'heavy' };
    return { kind: 'go_up', weight: roundTo(lastWeight + def.step, def.step), from: lastWeight, why: 'heavy_twice' };
  }

  // Light backs a topped range; it never stands in for one. Light short of the top means reps were
  // left in the tank, and the answer to that is the reps, not more weight.
  if (reached || (light && unranged)) {
    // Always one step. Topping the range and feeling light is a stronger reason to go up,
    // not a reason to go up twice as far — a double jump is how a working weight gets lost.
    return {
      kind: 'go_up',
      weight: roundTo(lastWeight + def.step, def.step),
      from: lastWeight,
      why: reached && light ? 'both' : reached ? 'all_top' : 'light',
    };
  }
  return { kind: 'hold', weight: lastWeight, why: 'chase' };
}

/** RPT reads the top set only; double progression reads every set with a range (to-failure sets don't count). */
function reachedTop(def: ExerciseDef, st: (SetStatus | null)[]): boolean {
  if (def.scheme === 'rpt') return st[0] === 'top';
  const ranged = st.filter((s) => s !== null);
  return ranged.length > 0 && ranged.every((s) => s === 'top');
}

/** Default value for the weight field when a card opens with nothing saved yet. */
export function defaultWeight(s: Suggestion, last: ExerciseLog | null): number | null {
  if (s.kind === 'go_up' || s.kind === 'too_heavy') return s.from ?? last?.weight ?? null;
  return s.weight;
}

export function weightChange(prev: number | null, cur: number | null): 'up' | 'down' | null {
  if (prev === null || cur === null) return null;
  if (cur > prev) return 'up';
  if (cur < prev) return 'down';
  return null;
}

/** Load that actually moved, for volume: both sides of a lever, bodyweight on added-weight lifts. */
export function effectiveLoad(def: ExerciseDef, weight: number | null, bodyWeight: number | null): number {
  switch (def.load) {
    case 'per_side':
      return (weight ?? 0) * 2;
    case 'added':
      return (bodyWeight ?? 0) + (weight ?? 0);
    case 'bodyweight':
      return bodyWeight ?? 0;
    default:
      return weight ?? 0;
  }
}

export function volumeOf(def: ExerciseDef, log: Pick<ExerciseLog, 'sets' | 'weight' | 'dropWeight' | 'dropReps'>, bodyWeight: number | null): number {
  if (def.measure !== 'reps') return 0;
  const weights = setWeights(def, log.weight);
  let v = 0;
  for (const s of log.sets) v += (s.reps ?? 0) * effectiveLoad(def, s.weight ?? weights[s.idx] ?? log.weight, bodyWeight);
  if (log.dropReps && log.dropWeight !== null) v += log.dropReps * effectiveLoad(def, log.dropWeight, bodyWeight);
  return Math.round(v);
}

/** Epley estimate; only meaningful for sets up to about 12 reps. */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0) return 0;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}
