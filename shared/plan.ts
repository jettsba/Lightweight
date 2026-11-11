// The plan document: one shape for creating, editing, previewing and importing a plan
// (docs/EDITOR.md §4). The editor validates with the same rules the server enforces.
import type { Equipment, LoadMode, Measure, Plan, Role, RptBackoff, Scheme } from './types.ts';

export interface ExerciseDoc {
  id?: string;
  name: string;
  subtitle: string;
  scheme: Scheme;
  measure: Measure;
  role: Role;
  sets: number;
  /** Double: one pair for every set. RPT: one pair per set. In the unit of `measure`;
   *  `[0, 0]` means the set is taken to failure. */
  ranges: [number, number][];
  /** Kilograms; null = "find your working weight". */
  initialWeight: number | null;
  load: LoadMode;
  equipment: Equipment | null;
  /** Kilograms. */
  step: number;
  rpt: RptBackoff | null;
  hasDrop: boolean;
  tips: string;
  photoId: string | null;
  /** Rest between sets in seconds, 1…REST_MAX; null = not set. */
  rest: number | null;
  /** Superset id, local to the document: consecutive items with the same one share a screen. */
  group: string | null;
}

export interface DayDoc {
  id?: string;
  title: string;
  items: ExerciseDoc[];
}

export interface PlanDoc {
  id?: string;
  name: string;
  description: string;
  /** Planned length, display only; null = open-ended. */
  weeks: number | null;
  /** Order is the letters: A, B, C… */
  days: DayDoc[];
}

export const LETTERS = 'ABCDEFG';
export const LIMITS = {
  days: LETTERS.length,
  superset: 3,
  sets: 10,
  name: 60,
  description: 140,
  dayTitle: 40,
  subtitle: 80,
  tips: 500,
  weeks: 104,
  range: 1000,
  weight: 1000,
  step: 50,
  items: 30,
  /** 59:59 — the editor's mm:ss field holds no more. */
  rest: 3599,
} as const;

export type IssueCode =
  | 'required'
  | 'too_long'
  | 'range'
  | 'sets'
  | 'rpt_sets'
  | 'step'
  | 'weight'
  | 'rpt_value'
  | 'weeks'
  | 'no_days'
  | 'too_many_days'
  | 'empty_day'
  | 'too_many_items'
  | 'superset';

/** `path` names the field: `name`, `days.1.title`, `days.0.items.2.ranges.1`… */
export interface Issue {
  path: string;
  code: IssueCode;
}

export function blankExercise(): ExerciseDoc {
  return {
    name: '', subtitle: '', scheme: 'double', measure: 'reps', role: 'base', sets: 3, ranges: [[8, 12]],
    initialWeight: null, load: 'total', equipment: null, step: 2.5, rpt: null, hasDrop: false, tips: '', photoId: null, rest: null, group: null,
  };
}

/** RPT ranges from the first one: each back-off set asks for two more reps (4–6 → 6–8 → 8–10). */
export function rptRanges(first: [number, number], sets: number): [number, number][] {
  return Array.from({ length: sets }, (_, i) => [first[0] + 2 * i, first[1] + 2 * i]);
}

/** Groups of one are not supersets. */
export function tidyGroups(items: ExerciseDoc[]): ExerciseDoc[] {
  return items.map((it, i) => {
    if (!it.group) return it;
    const alone = items[i - 1]?.group !== it.group && items[i + 1]?.group !== it.group;
    return alone ? { ...it, group: null } : it;
  });
}

/** Slot numbers from order: 1, 2, 3a, 3b, 4… — a superset shares a number. */
export function slotsOf(items: Pick<ExerciseDoc, 'group'>[]): string[] {
  const out: string[] = [];
  let n = 0;
  let letter = 0;
  items.forEach((it, i) => {
    const prev = items[i - 1];
    const joined = it.group !== null && prev?.group === it.group;
    if (!joined) {
      n++;
      letter = 0;
    }
    const grouped = it.group !== null && (joined || items[i + 1]?.group === it.group);
    out.push(grouped ? `${n}${'abcdefghij'[letter++]}` : String(n));
  });
  return out;
}

const blank = (s: string) => s.trim() === '';
const isInt = (n: number) => Number.isInteger(n);

export function validateExercise(e: ExerciseDoc, prefix = ''): Issue[] {
  const out: Issue[] = [];
  const at = (path: string, code: IssueCode) => out.push({ path: prefix + path, code });
  if (blank(e.name)) at('name', 'required');
  else if (e.name.trim().length > LIMITS.name) at('name', 'too_long');
  if (e.subtitle.trim().length > LIMITS.subtitle) at('subtitle', 'too_long');
  if (e.tips.length > LIMITS.tips) at('tips', 'too_long');
  if (!isInt(e.sets) || e.sets < 1 || e.sets > LIMITS.sets) at('sets', 'sets');
  if (e.scheme === 'rpt' && e.sets < 2) at('sets', 'rpt_sets');
  const want = e.scheme === 'rpt' ? e.sets : 1;
  for (let i = 0; i < want; i++) {
    const r = e.ranges[i];
    // [0, 0] is "to failure": no target to be in or out of.
    if (!r || !isInt(r[0]) || !isInt(r[1]) || (!(r[0] === 0 && r[1] === 0) && (r[0] < 1 || r[0] > r[1] || r[1] > LIMITS.range)))
      at(`ranges.${i}`, 'range');
  }
  if (e.load !== 'bodyweight' && !(e.step > 0 && e.step <= LIMITS.step)) at('step', 'step');
  if (e.initialWeight !== null && !(e.initialWeight >= 0 && e.initialWeight <= LIMITS.weight)) at('initialWeight', 'weight');
  if (e.scheme === 'rpt') {
    const v = e.rpt?.value ?? NaN;
    const ok = e.rpt?.mode === 'kg' ? v >= 0.5 && v <= 50 : v >= 1 && v <= 50;
    if (!ok) at('rpt', 'rpt_value');
  }
  return out;
}

export function validatePlan(doc: PlanDoc): Issue[] {
  const out: Issue[] = [];
  if (blank(doc.name)) out.push({ path: 'name', code: 'required' });
  else if (doc.name.trim().length > LIMITS.name) out.push({ path: 'name', code: 'too_long' });
  if (doc.description.trim().length > LIMITS.description) out.push({ path: 'description', code: 'too_long' });
  if (doc.weeks !== null && (!isInt(doc.weeks) || doc.weeks < 1 || doc.weeks > LIMITS.weeks)) out.push({ path: 'weeks', code: 'weeks' });
  if (doc.days.length === 0) out.push({ path: 'days', code: 'no_days' });
  if (doc.days.length > LIMITS.days) out.push({ path: 'days', code: 'too_many_days' });
  doc.days.forEach((d, di) => {
    if (blank(d.title)) out.push({ path: `days.${di}.title`, code: 'required' });
    else if (d.title.trim().length > LIMITS.dayTitle) out.push({ path: `days.${di}.title`, code: 'too_long' });
    if (d.items.length === 0) out.push({ path: `days.${di}.items`, code: 'empty_day' });
    if (d.items.length > LIMITS.items) out.push({ path: `days.${di}.items`, code: 'too_many_items' });
    const seen = new Set<string>();
    d.items.forEach((e, ii) => {
      out.push(...validateExercise(e, `days.${di}.items.${ii}.`));
      if (!e.group) return;
      const run = d.items[ii - 1]?.group === e.group;
      // A group that reappears after a gap, or grows past three, is not a superset.
      if (!run && seen.has(e.group)) out.push({ path: `days.${di}.items.${ii}`, code: 'superset' });
      seen.add(e.group);
      if (!run) {
        let n = 0;
        while (d.items[ii + n]?.group === e.group) n++;
        if (n > LIMITS.superset) out.push({ path: `days.${di}.items.${ii}`, code: 'superset' });
      }
    });
  });
  return out;
}

/** The editor's starting point for an existing plan. */
export function docFromPlan(plan: Plan, dayIds: Record<string, string>): PlanDoc {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    weeks: plan.weeks > 0 ? plan.weeks : null,
    days: plan.days.map((d) => ({
      id: dayIds[d.code],
      title: d.title,
      items: plan.exercises
        .filter((e) => e.dayCode === d.code)
        .sort((a, b) => a.position - b.position)
        .map((e) => ({
          id: e.id, name: e.name, subtitle: e.subtitle, scheme: e.scheme, measure: e.measure, role: e.role, sets: e.sets,
          ranges: e.ranges.map((r) => [r[0], r[1]] as [number, number]), initialWeight: e.initialWeight, load: e.load,
          equipment: e.equipment, step: e.step, rpt: e.rpt, hasDrop: e.hasDrop, tips: e.tips, photoId: e.photoId, rest: e.rest, group: e.group,
        })),
    })),
  };
}

// ---------------------------------------------------------------- reading a document off the wire

const SCHEMES: Scheme[] = ['double', 'rpt'];
const MEASURES: Measure[] = ['reps', 'm', 's'];
const ROLES: Role[] = ['warmup', 'anchor', 'base', 'isolation', 'finisher'];
const LOADS: LoadMode[] = ['total', 'per_side', 'added', 'bodyweight'];

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max * 2) : '');
const numOr = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const optId = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length <= 80 ? v : undefined);

/** Coerces untrusted JSON into the document shape. It never throws; `validatePlan` judges it. */
export function readDoc(raw: unknown): PlanDoc {
  const o = (raw ?? {}) as Record<string, unknown>;
  const days = Array.isArray(o.days) ? o.days.slice(0, LIMITS.days + 1) : [];
  return {
    name: str(o.name, LIMITS.name).trim(),
    description: str(o.description, LIMITS.description).trim(),
    weeks: o.weeks === null || o.weeks === undefined ? null : numOr(o.weeks, -1),
    days: days.map((d: unknown) => {
      const dd = (d ?? {}) as Record<string, unknown>;
      const items = Array.isArray(dd.items) ? dd.items.slice(0, LIMITS.items + 1) : [];
      return {
        id: optId(dd.id),
        title: str(dd.title, LIMITS.dayTitle).trim(),
        items: items.map((e: unknown) => {
          const x = (e ?? {}) as Record<string, unknown>;
          const scheme = oneOf(x.scheme, SCHEMES, 'double');
          const rpt = (x.rpt ?? null) as Record<string, unknown> | null;
          const ranges = Array.isArray(x.ranges)
            ? x.ranges.slice(0, LIMITS.sets).map((r: unknown) => {
                const a = Array.isArray(r) ? r : [];
                return [numOr(a[0], 0), numOr(a[1], 0)] as [number, number];
              })
            : [];
          const load = oneOf(x.load, LOADS, 'total');
          return {
            id: optId(x.id),
            name: str(x.name, LIMITS.name).trim(),
            subtitle: str(x.subtitle, LIMITS.subtitle).trim(),
            scheme,
            measure: scheme === 'rpt' ? 'reps' : oneOf(x.measure, MEASURES, 'reps'),
            role: oneOf(x.role, ROLES, 'base'),
            sets: numOr(x.sets, 0),
            ranges: scheme === 'rpt' ? ranges : ranges.slice(0, 1),
            initialWeight: x.initialWeight === null || x.initialWeight === undefined ? null : numOr(x.initialWeight, -1),
            load,
            equipment: x.equipment === 'plates' || x.equipment === 'cable' || x.equipment === 'dumbbells' ? x.equipment : null,
            step: load === 'bodyweight' ? numOr(x.step, 0) : numOr(x.step, 0),
            rpt: scheme === 'rpt' && rpt ? { mode: rpt.mode === 'kg' ? 'kg' : 'pct', value: numOr(rpt.value, 0) } : null,
            hasDrop: x.hasDrop === true,
            tips: str(x.tips, LIMITS.tips),
            photoId: typeof x.photoId === 'string' && /^[0-9a-f]{64}$/.test(x.photoId) ? x.photoId : null,
            rest: typeof x.rest === 'number' && Number.isInteger(x.rest) && x.rest > 0 && x.rest <= LIMITS.rest ? x.rest : null,
            group: typeof x.group === 'string' && x.group ? x.group.slice(0, 80) : null,
          } satisfies ExerciseDoc;
        }),
      };
    }),
  };
}
