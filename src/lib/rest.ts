import { create } from 'zustand';

/**
 * The rest timer: time since the last set was written on the screen you are on. It runs from the
 * first set typed until the last set on the screen is filled, then goes away — what it measures
 * is the rest between sets, not the workout.
 *
 * Whether it shows is a device setting, like units: it belongs to the phone in the gym.
 */
const KEY = 'lw.restTimer';

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export const useRestTimer = create<{ on: boolean; setOn: (on: boolean) => void }>((set) => ({
  on: stored(),
  setOn: (on) => {
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // Still switches for this visit.
    }
    set({ on });
  },
}));

interface RestCard {
  sets: string[];
  setAt?: number;
}

/** The rest running on a screen: when it started (ms) and the planned length (s) of the exercise
 *  last written, or null when there is no rest to time — nothing typed yet, every set already
 *  filled, or the sets came from the server rather than from typing. */
export function restOf(
  cards: { sets: number; rest?: number | null; draft: RestCard | undefined }[],
): { since: number; limit: number | null } | null {
  let out: { since: number; limit: number | null } | null = null;
  let any = false;
  let open = false;
  for (const { sets, rest, draft } of cards) {
    if (!draft) continue;
    for (let i = 0; i < sets; i++) {
      if ((draft.sets[i] ?? '').trim() === '') open = true;
      else any = true;
    }
    if (draft.setAt !== undefined && (!out || draft.setAt > out.since)) out = { since: draft.setAt, limit: rest ?? null };
  }
  return any && open ? out : null;
}

/** The one way a length of time is written: 1h 05m 03s · 25m 03s · 45s. Larger units only once
 *  they are reached; the ones after the first keep two digits, so a running clock holds its width. */
export function fmtHMS(seconds: number, u: { h: string; m: string; s: string }): string {
  const t = Math.max(0, Math.floor(seconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}${u.h} ${p(m)}${u.m} ${p(s)}${u.s}`;
  if (m > 0) return `${m}${u.m} ${p(s)}${u.s}`;
  return `${s}${u.s}`;
}

// ---------------------------------------------------------------- the editor's mm:ss field
// Typed like a microwave: digits fill from the right, so 3-0-0 is 3 m 00 s. The field holds
// only the digits; the mask is drawn from them.

const MAX = 3599;

/** Seconds to the digits that type them: 180 → "300", 45 → "45". */
export function restDigits(sec: number | null): string {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}${String(s).padStart(2, '0')}` : String(s);
}

/** Typed digits to seconds; 90 seconds typed as "90" is read as 1 m 30 s. Zero is no rest. */
export function restFromDigits(d: string): number | null {
  if (!/^\d+$/.test(d)) return null;
  const total = Number(d.slice(0, -2) || 0) * 60 + Number(d.slice(-2));
  return total > 0 ? Math.min(total, MAX) : null;
}
