import { allTop, evaluateSet, setValue, totalReps, usesWeight } from './progression.ts';
import type { Achievement, AchievementKind, ExerciseDef, ExerciseLog, PastLog } from './types.ts';
import { fmtLoad, fmtLoadChange } from './format.ts';

const RANK: Record<AchievementKind, number> = { pr: 0, new_weight: 1, rep_pr: 2, maxed: 3 };

/** The weight a session is judged by: the top set for RPT, the working weight otherwise. */
export function topWeight(def: ExerciseDef, log: Pick<ExerciseLog, 'weight' | 'sets'>): number | null {
  if (!usesWeight(def)) return null;
  const first = [...log.sets].sort((a, b) => a.idx - b.idx)[0];
  return first?.weight ?? log.weight;
}

function firstSetHeld(def: ExerciseDef, log: Pick<ExerciseLog, 'sets'>): boolean {
  const first = [...log.sets].sort((a, b) => a.idx - b.idx)[0];
  const st = first ? evaluateSet(def, first.idx, setValue(def, first)) : null;
  return st === 'top' || st === 'in';
}

/**
 * Breakthroughs of one workout, at most one per exercise, strongest first.
 * `history` holds earlier finished logs only (newest first). No history means
 * a first session: nothing to break through yet, so nothing is claimed.
 */
export function computeAchievements(
  defs: ExerciseDef[],
  today: Record<string, ExerciseLog>,
  history: Record<string, PastLog[]>,
  deload: boolean,
): Achievement[] {
  if (deload) return [];
  const out: Achievement[] = [];
  for (const def of defs) {
    const log = today[def.id];
    const hist = history[def.id] ?? [];
    if (!log || hist.length === 0 || log.sets.every((s) => setValue(def, s) === null)) continue;
    const candidates: Achievement[] = [];
    const add = (kind: AchievementKind, detail: string, data: Omit<NonNullable<Achievement['data']>, 'load'> = {}) =>
      candidates.push({ exerciseId: def.id, nameEn: def.nameEn, kind, detail, data: { load: def.load, ...data } });

    const cur = topWeight(def, log);
    const held = firstSetHeld(def, log);
    if (cur !== null && held) {
      const prevMax = Math.max(...hist.map((h) => topWeight(def, h) ?? -Infinity));
      const prev = topWeight(def, hist[0]!);
      if (Number.isFinite(prevMax) && cur > prevMax) add('pr', fmtLoadChange(def.load, prevMax, cur), { from: prevMax, to: cur });
      else if (prev !== null && cur > prev) add('new_weight', fmtLoadChange(def.load, prev, cur), { from: prev, to: cur });
    }

    if (def.scheme !== 'distance') {
      const same = hist.filter((h) => topWeight(def, h) === cur);
      const reps = totalReps(log);
      if (same.length > 0 && reps > Math.max(...same.map(totalReps))) {
        add('rep_pr', cur === null ? `${reps} reps` : `${reps} reps at ${fmtLoad(def.load, cur)}`, { reps, at: cur });
      }
    }

    const lastSame = hist.find((h) => topWeight(def, h) === cur);
    if (allTop(def, log) && !(lastSame && allTop(def, lastSame))) add('maxed', 'Every set topped out');

    candidates.sort((a, b) => RANK[a.kind] - RANK[b.kind]);
    if (candidates[0]) out.push(candidates[0]);
  }
  return out.sort((a, b) => RANK[a.kind] - RANK[b.kind]);
}
