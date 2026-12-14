import type { ExerciseDef, PlanDay, Range } from './types.ts';

const DAY_MS = 86_400_000;

function utcDay(y: number, m: number, d: number): number {
  return Date.UTC(y, m - 1, d);
}

/** Weeks since the plan's first day, counting up for as long as you keep training. A plan is
 *  static: the number is a statistic, nothing in the program depends on it. */
export function weekOf(startDate: string, today: Date): number {
  const [y, m, d] = startDate.split('-').map(Number) as [number, number, number];
  const days = Math.floor((utcDay(today.getFullYear(), today.getMonth() + 1, today.getDate()) - utcDay(y, m, d)) / DAY_MS);
  if (days < 0) return 1;
  return Math.floor(days / 7) + 1;
}

/** A local calendar day as YYYY-MM-DD. */
export function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** How an exercise name is matched across plans: case, spacing and yo/е do not make a new
 *  exercise. Computed here, never in SQL — SQLite's lower() does not fold Cyrillic. */
export function nameKey(name: string): string {
  return name.normalize('NFKC').toLowerCase().replace(/\u0451/g, 'е').replace(/\s+/g, ' ').trim();
}

export function exercisesFor(exercises: ExerciseDef[], dayCode: string): ExerciseDef[] {
  return exercises.filter((e) => e.dayCode === dayCode).sort((a, b) => a.position - b.position);
}

/** Supersets share a screen; everything else gets its own. Order follows the program. */
export function pagesOf(exercises: ExerciseDef[]): ExerciseDef[][] {
  const pages: ExerciseDef[][] = [];
  const byGroup = new Map<string, ExerciseDef[]>();
  for (const e of exercises) {
    if (!e.group) {
      pages.push([e]);
      continue;
    }
    const page = byGroup.get(e.group);
    if (page) page.push(e);
    else {
      const fresh = [e];
      byGroup.set(e.group, fresh);
      pages.push(fresh);
    }
  }
  return pages;
}

/** The day after the last one logged, round the rotation; the first day when nothing is logged
 *  on this plan yet. Home pre-selects it; the A/B/C picker is how you choose another. */
export function nextDay(days: PlanDay[], lastDayCode: string | null): string {
  const ordered = [...days].sort((a, b) => a.position - b.position);
  const first = ordered[0]?.code ?? 'A';
  if (!lastDayCode) return first;
  const i = ordered.findIndex((d) => d.code === lastDayCode);
  return i >= 0 ? (ordered[(i + 1) % ordered.length]?.code ?? first) : first;
}

/** `[0, 0]`: the set has no target and is taken to failure. Written this way so a log's snapshot
 *  carries it like any other range, and an older client reads it as "no target" rather than as a
 *  number it must honour. */
export function toFailure(r: Range): boolean {
  return r[0] === 0 && r[1] === 0;
}

export function rangeFor(def: ExerciseDef, idx: number): Range {
  return def.ranges[idx] ?? def.ranges[def.ranges.length - 1] ?? [0, 0];
}
