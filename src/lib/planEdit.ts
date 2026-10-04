// Reordering and superset moves for the plan editor, as pure functions over a day's items.
import { type ExerciseDoc, LIMITS, tidyGroups } from '../../shared/plan';

const uid = () => Math.random().toString(36).slice(2, 10);

/** The block an item belongs to: its whole superset, or just itself. Inclusive bounds. */
export function runOf(items: Pick<ExerciseDoc, 'group'>[], i: number): [number, number] {
  const g = items[i]?.group;
  if (!g) return [i, i];
  let s = i;
  let e = i;
  while (s > 0 && items[s - 1]?.group === g) s--;
  while (e < items.length - 1 && items[e + 1]?.group === g) e++;
  return [s, e];
}

/** One step up or down. Inside a superset it swaps with the neighbour; at the superset's edge, or
 *  for a single exercise, the whole block jumps over the next block — a superset is never split
 *  by a move, only by unlinking. */
export function move(items: ExerciseDoc[], i: number, dir: -1 | 1): ExerciseDoc[] {
  const [s, e] = runOf(items, i);
  const j = i + dir;
  if (s !== e && j >= s && j <= e) {
    const out = [...items];
    [out[i], out[j]] = [out[j]!, out[i]!];
    return out;
  }
  const block = items.slice(s, e + 1);
  if (dir === -1) {
    if (s === 0) return items;
    const [ps] = runOf(items, s - 1);
    return [...items.slice(0, ps), ...block, ...items.slice(ps, s), ...items.slice(e + 1)];
  }
  if (e === items.length - 1) return items;
  const [, ne] = runOf(items, e + 1);
  return [...items.slice(0, s), ...items.slice(e + 1, ne + 1), ...block, ...items.slice(ne + 1)];
}

export function canMove(items: ExerciseDoc[], i: number, dir: -1 | 1): boolean {
  return move(items, i, dir) !== items;
}

/** The gap after item `g`: true when both sides are already one superset. */
export function linked(items: ExerciseDoc[], g: number): boolean {
  const a = items[g]?.group;
  return !!a && a === items[g + 1]?.group;
}

export function canLink(items: ExerciseDoc[], g: number): boolean {
  if (g < 0 || g >= items.length - 1 || linked(items, g)) return false;
  const [s1, e1] = runOf(items, g);
  const [s2, e2] = runOf(items, g + 1);
  return e1 - s1 + 1 + (e2 - s2 + 1) <= LIMITS.superset;
}

/** Joins the blocks on both sides of the gap after `g` into one superset. */
export function link(items: ExerciseDoc[], g: number): ExerciseDoc[] {
  if (!canLink(items, g)) return items;
  const [s] = runOf(items, g);
  const [, e] = runOf(items, g + 1);
  const group = items[g]!.group ?? items[g + 1]!.group ?? uid();
  return items.map((it, i) => (i >= s && i <= e ? { ...it, group } : it));
}

/** Splits a superset at the gap after `g`; a side left with one exercise stops being a superset. */
export function unlink(items: ExerciseDoc[], g: number): ExerciseDoc[] {
  if (!linked(items, g)) return items;
  const [, e] = runOf(items, g);
  const group = uid();
  return tidyGroups(items.map((it, i) => (i > g && i <= e ? { ...it, group } : it)));
}

/** Removing an item may leave a superset of one behind. */
export function removeAt(items: ExerciseDoc[], i: number): ExerciseDoc[] {
  return tidyGroups(items.filter((_, k) => k !== i));
}
