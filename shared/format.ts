/** 77.5 → "77.5", 80 → "80", 67.25 → "67.25". */
export function fmtKg(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/**
 * Durations carry their unit, because a bare "3:56" under a label reading TIME
 * is read as three hours fifty-six by the person who just trained for four minutes.
 * 3725 → "1h 02m", 236 → "3m 56s", 41 → "41s".
 */
export function fmtDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`;
  return `${sec}s`;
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

/** "75 → 77.5 kg", "20 → 22.5 kg / side", "+10 → +15 kg": the unit follows how the machine is loaded. */
export function fmtLoadChange(load: string, from: number, to: number): string {
  if (load === 'added') return `+${fmtKg(from)} → +${fmtKg(to)} kg`;
  return `${fmtKg(from)} → ${fmtKg(to)} kg${load === 'per_side' ? ' / side' : ''}`;
}

export function fmtLoad(load: string, w: number): string {
  if (load === 'added') return w === 0 ? 'BW' : `+${fmtKg(w)} kg`;
  return `${fmtKg(w)} kg${load === 'per_side' ? ' / side' : ''}`;
}
