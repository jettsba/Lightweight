/** 77.5 → "77.5", 80 → "80", 67.25 → "67.25". */
export function fmtKg(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** A running workout clock. Minutes carry on past sixty so a long session still reads as
 *  one number; hours only appear once "90:00" would be harder to parse than "01:30:00". */
export function fmtClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const pad = (n: number) => String(n).padStart(2, '0');
  if (s < 90 * 60) return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtWeekday(iso: string): string {
  return DAYS[new Date(iso).getDay()] ?? '';
}

/** "Tue 29 Sep" in the viewer's time zone. */
export function fmtDate(iso: string): string {
  const d = new Date(iso);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "29 Sep 2026" — a date you might write on a calendar, with the year, for facts that
 *  outlive the week they happened in. */
export function fmtFullDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtShortDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Parses "62,5" and "62.5"; anything else is null. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '' || !/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

export function parseInteger(text: string): number | null {
  const t = text.trim();
  if (t === '' || !/^\d+$/.test(t)) return null;
  return Number(t);
}

/** A timed set as typed: "90", "1:30" or "1.30" are all ninety seconds. */
export function parseDuration(text: string): number | null {
  const t = text.trim().replace(/[.,]/, ':');
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(\d+):([0-5]\d)$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 90 → "1:30", 45 → "0:45". */
export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "75 → 77.5 kg", "20 → 22.5 kg / side", "+10 → +15 kg": the unit follows how the machine is loaded. */
export function fmtLoadChange(load: string, from: number, to: number): string {
  if (load === 'added') return `+${fmtKg(from)} → +${fmtKg(to)} kg`;
  return `${fmtKg(from)} → ${fmtKg(to)} kg${load === 'per_side' ? ' / side' : ''}`;
}

export function fmtLoad(load: string, w: number): string {
  if (load === 'added') return w === 0 ? 'BW' : `+${fmtKg(w)} kg`;
  return `${fmtKg(w)} kg${load === 'per_side' ? ' / side' : ''}`;
}
