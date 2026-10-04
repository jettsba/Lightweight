import { create } from 'zustand';
import { fmtKg, parseNumber } from '../../shared/format';

/**
 * Units are a display-and-input layer only. Everything is stored in metric — kilograms and
 * centimetres — and every calculation (progression, plate weights, volume) stays metric. This
 * module is the only place kg/cm turn into lb/in and back, so a wrong number can only ever come
 * from here. Storage is never touched, so switching back and forth is lossless.
 *
 * The chosen system is a device setting, like the language: it is read on screens that exist
 * before an account does, so it cannot live on the account.
 */
export type UnitSystem = 'metric' | 'imperial';

export const UNIT_SYSTEMS: { code: UnitSystem; label: string }[] = [
  { code: 'metric', label: 'KG · CM' },
  { code: 'imperial', label: 'LB · IN' },
];

// Exact, legally defined conversions. Weights are stored in kg, lengths in cm.
const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const cmToIn = (cm: number) => cm / CM_PER_IN;
export const inToCm = (inch: number) => inch * CM_PER_IN;

/** One decimal: a tenth of a pound or an inch is as fine as anyone reads, and it round-trips
 *  (type 135 lb → store 61.235 kg → show 135.0 lb) without drifting on repeated edits. */
const round1 = (n: number) => String(Math.round(n * 10) / 10);

/** A stored weight (kg) as the number to show. Metric keeps the app's two-decimal kg; imperial
 *  is pounds to one decimal. No unit word — the caller adds it. */
export function fmtWeight(kg: number, sys: UnitSystem): string {
  return sys === 'imperial' ? round1(kgToLb(kg)) : fmtKg(kg);
}

/** A stored length (cm) as the number to show: centimetres, or inches to one decimal. */
export function fmtLength(cm: number, sys: UnitSystem): string {
  return sys === 'imperial' ? round1(cmToIn(cm)) : fmtKg(cm);
}

/** A typed weight, in whatever unit is on screen, back to kilograms for storage. */
export function parseWeightKg(text: string, sys: UnitSystem): number | null {
  const n = parseNumber(text);
  if (n === null) return null;
  return sys === 'imperial' ? lbToKg(n) : n;
}

/** A typed weight, snapped to a known one when the text is exactly how that one is shown. Pounds
 *  show one decimal (≈ 0.045 kg), so "165.3" read back is 74.98 kg; when 165.3 is just the 75 kg
 *  it was shown for, the weight is 75 — not a change nobody made. */
export function parseWeightNear(text: string, sys: UnitSystem, known: (number | null | undefined)[]): number | null {
  const kg = parseWeightKg(text, sys);
  if (kg === null || sys === 'metric') return kg;
  const shown = fmtWeight(kg, sys);
  return known.find((k): k is number => typeof k === 'number' && fmtWeight(k, sys) === shown) ?? kg;
}

/** A typed length, in whatever unit is on screen, back to centimetres for storage. */
export function parseLengthCm(text: string, sys: UnitSystem): number | null {
  const n = parseNumber(text);
  if (n === null) return null;
  return sys === 'imperial' ? inToCm(n) : n;
}

const KEY = 'lw.units';

function stored(): UnitSystem {
  try {
    if (localStorage.getItem(KEY) === 'imperial') return 'imperial';
  } catch {
    // Storage blocked: metric is the default.
  }
  return 'metric';
}

export const useUnits = create<{ sys: UnitSystem; setSys: (sys: UnitSystem) => void }>((set) => ({
  sys: stored(),
  setSys: (sys) => {
    try {
      localStorage.setItem(KEY, sys);
    } catch {
      // Still switches for this visit.
    }
    set({ sys });
  },
}));

/** The current system outside a component — input parsing in event handlers. */
export const unitsNow = () => useUnits.getState().sys;
