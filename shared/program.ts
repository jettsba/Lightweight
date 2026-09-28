import type { ExerciseDef, Plan, PlanDay, Range } from './types.ts';

const DAY_MS = 86_400_000;

function utcDay(y: number, m: number, d: number): number {
  return Date.UTC(y, m - 1, d);
}

/** Calendar week of the plan for a local date. Before the start date it is week 1. */
/** Weeks since the first day, counting up for as long as you keep training. There is no
 *  end date: a plan is a rotation, not a countdown. */
export function weekOf(startDate: string, today: Date): number {
  const [y, m, d] = startDate.split('-').map(Number) as [number, number, number];
  const days = Math.floor((utcDay(today.getFullYear(), today.getMonth() + 1, today.getDate()) - utcDay(y, m, d)) / DAY_MS);
  if (days < 0) return 1;
  return Math.floor(days / 7) + 1;
}

/** Which week of the plan that calendar week lands on. The plan starts over when it runs
 *  out, so week 13 of a twelve-week rotation is its week 1 again — deloads and block swaps
 *  keep working instead of leaving a day with no exercises. */
export function programWeek(week: number, weeks: number): number {
  return weeks > 0 ? ((week - 1) % weeks) + 1 : week;
}

export function daysUntilStart(startDate: string, today: Date): number {
  const [y, m, d] = startDate.split('-').map(Number) as [number, number, number];
  return Math.round((utcDay(y, m, d) - utcDay(today.getFullYear(), today.getMonth() + 1, today.getDate())) / DAY_MS);
}

export function isDeload(plan: Pick<Plan, 'deloadWeeks'>, week: number): boolean {
  return plan.deloadWeeks.includes(week);
}

export function exercisesFor(exercises: ExerciseDef[], dayCode: string, week: number): ExerciseDef[] {
  return exercises
    .filter((e) => e.dayCode === dayCode && e.weekFrom <= week && week <= e.weekTo)
    .sort((a, b) => a.position - b.position);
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

/** Next day in the A → B → C rotation; with no history, the program's weekday, else the first day. */
export function nextDay(days: PlanDay[], lastDayCode: string | null, today: Date): string {
  const ordered = [...days].sort((a, b) => a.position - b.position);
  const first = ordered[0]?.code ?? 'A';
  if (lastDayCode) {
    const i = ordered.findIndex((d) => d.code === lastDayCode);
    if (i >= 0) return ordered[(i + 1) % ordered.length]?.code ?? first;
  }
  const byWeekday: Record<number, number> = { 2: 0, 4: 1, 6: 2 };
  const idx = byWeekday[today.getDay()];
  return idx !== undefined ? (ordered[idx]?.code ?? first) : first;
}

export function setsFor(def: ExerciseDef, deload: boolean): number {
  return deload ? Math.min(2, def.sets) : def.sets;
}

export function rangeFor(def: ExerciseDef, idx: number): Range {
  if (def.scheme === 'distance') {
    const d = def.targetDistance ?? 0;
    return [d, d];
  }
  return def.ranges[idx] ?? def.ranges[def.ranges.length - 1] ?? [0, 0];
}

export function hasDropSet(def: ExerciseDef, deload: boolean): boolean {
  return def.hasDrop && !deload;
}
