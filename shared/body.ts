import type { BodyField, Sex } from './types';

/** One saved reading: any subset of the fields, all in kg and cm. */
export type BodyRow = { measured_at: string } & Partial<Record<BodyField, number | null>>;

export interface Point {
  /** ISO timestamp. */
  at: string;
  value: number;
}

/** The golden ratio, the classic target for shoulders ÷ waist. */
export const ADONIS_GOAL = 1.618;

/** US Navy body-fat estimate, in percent, from girths and height in cm. Null when the girths
 *  cannot be right (a neck as wide as the waist) or the result falls outside what a person has. */
export function navyFat(sex: Sex, heightCm: number, waist: number, neck: number, hips?: number | null): number | null {
  let bf: number;
  if (sex === 'm') {
    if (waist - neck <= 0) return null;
    bf = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(heightCm)) - 450;
  } else {
    if (!hips || waist + hips - neck <= 0) return null;
    bf = 495 / (1.29579 - 0.35004 * Math.log10(waist + hips - neck) + 0.221 * Math.log10(heightCm)) - 450;
  }
  return bf >= 2 && bf <= 70 ? bf : null;
}

/** Readings saved this close to each other are one sitting with the tape. */
const SITTING_MS = 30 * 60 * 1000;

/** A value worked out from several fields, each the latest reading at the time: a new reading
 *  of any one of them moves it. Points start once every field has a reading. */
export function combined(rows: BodyRow[], fields: BodyField[], fn: (v: Record<BodyField, number>) => number | null): Point[] {
  const now: Partial<Record<BodyField, number>> = {};
  const out: Point[] = [];
  for (const r of [...rows].sort((a, b) => a.measured_at.localeCompare(b.measured_at))) {
    let touched = false;
    for (const f of fields) {
      const v = r[f];
      if (typeof v === 'number') {
        now[f] = v;
        touched = true;
      }
    }
    if (!touched || fields.some((f) => now[f] === undefined)) continue;
    const value = fn(now as Record<BodyField, number>);
    if (value === null || !Number.isFinite(value)) continue;
    const p = { at: r.measured_at, value };
    // Each girth is saved as its own row, a few seconds or minutes apart: rows within one
    // sitting are one reading, shown at the last of them with every field it took.
    const prev = out[out.length - 1];
    if (prev && Date.parse(p.at) - Date.parse(prev.at) <= SITTING_MS) out[out.length - 1] = p;
    else out.push(p);
  }
  return out;
}

/** Shoulders ÷ waist. */
export const adonisSeries = (rows: BodyRow[]) => combined(rows, ['shoulders', 'waist'], (v) => (v.waist > 0 ? v.shoulders / v.waist : null));

/** Body fat in percent over time; needs waist and neck, and hips for women. */
export function fatSeries(rows: BodyRow[], sex: Sex, heightCm: number): Point[] {
  const fields: BodyField[] = sex === 'f' ? ['waist', 'neck', 'hips'] : ['waist', 'neck'];
  return combined(rows, fields, (v) => navyFat(sex, heightCm, v.waist, v.neck, v.hips));
}

/** Weight × (1 − fat) at the latest of either: weight is logged most days, the girths less often. */
export function leanSeries(rows: BodyRow[], sex: Sex, heightCm: number): Point[] {
  const fields: BodyField[] = sex === 'f' ? ['body_weight', 'waist', 'neck', 'hips'] : ['body_weight', 'waist', 'neck'];
  return combined(rows, fields, (v) => {
    const bf = navyFat(sex, heightCm, v.waist, v.neck, v.hips);
    return bf === null ? null : v.body_weight * (1 - bf / 100);
  });
}
