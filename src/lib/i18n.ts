import { useState } from 'react';
import { create } from 'zustand';
import { fmtKg } from '../../shared/format';
import type { Achievement } from '../../shared/types';
import { type Dict, en } from '../i18n/en';
import { ru } from '../i18n/ru';
import { ApiError } from './api';

export type Lang = 'en' | 'ru';
export const LANGS: { code: Lang; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
];

const KEY = 'lw.lang';

/** A device setting, like the theme would be: it is read before sign-in, on the sign-in screen
 *  itself, so it cannot live on the account. English unless chosen otherwise. */
function stored(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'en' || v === 'ru') return v;
  } catch {
    // Storage blocked: the default is fine.
  }
  return 'en';
}

export const useLang = create<{ lang: Lang; setLang: (lang: Lang) => void }>((set) => ({
  lang: stored(),
  setLang: (lang) => {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      // Still switches for this visit.
    }
    document.documentElement.lang = lang;
    set({ lang });
  },
}));
document.documentElement.lang = useLang.getState().lang;

/** Dates and loads in the words of one language. Numbers keep the dot either way: they are
 *  typed with it, and "77.5" reads the same in both. */
function formatters(d: Dict) {
  const date = (iso: string) => {
    const x = new Date(iso);
    return `${d.days[x.getDay()]} ${x.getDate()} ${d.months[x.getMonth()]}`;
  };
  const loadUnit = (load: string) => (load === 'per_side' ? d.unit.perSide : d.unit.kg);
  return {
    /** "Tue 29 Sep" · "Вт 29 сен" */
    date,
    /** "29 Sep" */
    shortDate: (iso: string) => {
      const x = new Date(iso);
      return `${x.getDate()} ${d.months[x.getMonth()]}`;
    },
    /** "29 Sep 2026" */
    fullDate: (iso: string) => {
      const x = new Date(iso);
      return `${x.getDate()} ${d.months[x.getMonth()]} ${x.getFullYear()}`;
    },
    weekday: (iso: string) => d.days[new Date(iso).getDay()] ?? '',
    loadUnit,
    /** "77.5 kg", "20 kg / side", "+10 kg", "BW" */
    load: (load: string, w: number) => {
      if (load === 'added') return w === 0 ? d.unit.bodyweight : `+${fmtKg(w)} ${d.unit.kg}`;
      return `${fmtKg(w)} ${loadUnit(load)}`;
    },
    /** "75 → 77.5 kg", "+10 → +15 kg" */
    loadChange: (load: string, from: number, to: number) => {
      if (load === 'added') return `+${fmtKg(from)} → +${fmtKg(to)} ${d.unit.kg}`;
      return `${fmtKg(from)} → ${fmtKg(to)} ${loadUnit(load)}`;
    },
  };
}

export type T = Dict & { lang: Lang; fmt: ReturnType<typeof formatters> };
const BUILT: Record<Lang, T> = {
  en: { ...en, lang: 'en', fmt: formatters(en) },
  ru: { ...ru, lang: 'ru', fmt: formatters(ru) },
};

/** One random draw per visit to a screen. It is a position, not a line: re-renders keep it, a
 *  language switch shows the same position in the other language's list, the next visit draws
 *  again. Use it with `drawFrom` for every slot that rotates through a list. */
export function useDraw(): number {
  const [draw] = useState(Math.random);
  return draw;
}

export function drawFrom<V>(list: readonly V[], draw: number): V {
  return list[Math.floor(draw * list.length)]!;
}

/** The current language's strings and formatters; the component re-renders when it changes. */
export function useT(): T {
  return BUILT[useLang((s) => s.lang)];
}

/** The same, outside a component: validation messages and toasts made in event handlers. */
export function tNow(): T {
  return BUILT[useLang.getState().lang];
}

/** What to tell the person about a failed request. In English the server's own sentence is
 *  already right; in another language it is replaced by its code, never shown half-translated. */
export function errText(t: T, e: unknown, fallback: string): string {
  if (!(e instanceof ApiError)) return fallback;
  if (t.lang === 'en') return e.message;
  const known = t.errors[e.code as keyof Dict['errors']];
  return known ?? (e.status === 0 ? t.errors.offline : fallback);
}

/** An achievement's line, rebuilt from its numbers; `detail` (English, from the server) is the
 *  fallback for a summary written before the numbers were sent. */
export function achievementText(t: T, a: Achievement): string {
  const x = a.data;
  if (!x) return a.detail;
  if ((a.kind === 'pr' || a.kind === 'new_weight') && x.from !== undefined && x.to !== undefined) {
    return t.fmt.loadChange(x.load, x.from, x.to);
  }
  if (a.kind === 'rep_pr' && x.reps !== undefined) {
    return x.at === null || x.at === undefined ? t.done.reps(x.reps) : t.done.repsAt(x.reps, t.fmt.load(x.load, x.at));
  }
  if (a.kind === 'maxed') return t.done.everySetTopped;
  return a.detail;
}
