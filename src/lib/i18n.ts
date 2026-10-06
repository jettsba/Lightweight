import { useState } from 'react';
import { create } from 'zustand';
import type { Achievement } from '../../shared/types';
import { type Dict, en } from '../i18n/en';
import { ru } from '../i18n/ru';
import { ApiError } from './api';
import { fmtLength, fmtWeight, type UnitSystem, useUnits } from './units';

import { type Lang, langFrom } from './locale';

export type { Lang };
export const LANGS: { code: Lang; name: string; short: string }[] = [
  { code: 'en', name: 'English', short: 'EN' },
  { code: 'ru', name: 'Русский', short: 'RU' },
];

const KEY = 'lw.lang';

/** A device setting, like the theme: it is read before sign-in, on the sign-in screen itself, so
 *  it cannot live on the account. The device's own language until one is chosen here. */
function stored(): Lang {
  try {
    // Arriving from the landing, which says which language it was read in: that is a choice.
    const url = new URL(location.href);
    const given = url.searchParams.get('lang');
    if (given === 'en' || given === 'ru') {
      localStorage.setItem(KEY, given);
      url.searchParams.delete('lang');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
      return given;
    }
    const v = localStorage.getItem(KEY);
    if (v === 'en' || v === 'ru') return v;
  } catch {
    // Storage blocked: the device's language is fine.
  }
  return langFrom(navigator.languages?.length ? navigator.languages : [navigator.language]);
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

/** Dates in the words of one language, weights and lengths in the numbers and words of one unit
 *  system. Weights arrive and leave in kilograms, lengths in centimetres; the unit layer is the
 *  only thing that converts. The decimal dot is kept either way: it is typed with it, and "77.5"
 *  reads the same in both languages. */
function formatters(d: Dict, sys: UnitSystem) {
  const date = (iso: string) => {
    const x = new Date(iso);
    return `${d.days[x.getDay()]} ${x.getDate()} ${d.months[x.getMonth()]}`;
  };
  const imperial = sys === 'imperial';
  const weightUnit = imperial ? d.unit.lb : d.unit.kg;
  const lengthUnit = imperial ? d.unit.in : d.unit.cm;
  const perSide = imperial ? d.unit.perSideLb : d.unit.perSide;
  const loadUnit = (load: string) => (load === 'per_side' ? perSide : weightUnit);
  const w = (kg: number) => fmtWeight(kg, sys);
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
    /** The bare unit word for the current system: kg/lb, cm/in. */
    weightUnit,
    lengthUnit,
    /** A stored weight (kg) or length (cm) as the display number, no unit word. */
    weightNum: w,
    lengthNum: (cm: number) => fmtLength(cm, sys),
    loadUnit,
    /** "77.5 kg", "20 kg / side", "+10 kg", "BW" — converted to the current system. */
    load: (load: string, kg: number) => {
      if (load === 'added') return kg === 0 ? d.unit.bodyweight : `+${w(kg)} ${weightUnit}`;
      return `${w(kg)} ${loadUnit(load)}`;
    },
    /** "75 → 77.5 kg", "+10 → +15 kg" — converted to the current system. */
    loadChange: (load: string, from: number, to: number) => {
      if (load === 'added') return `+${w(from)} → +${w(to)} ${weightUnit}`;
      return `${w(from)} → ${w(to)} ${loadUnit(load)}`;
    },
  };
}

export type T = Dict & { lang: Lang; fmt: ReturnType<typeof formatters> };
/** Language × unit system: four small objects, built once, swapped by the two device settings. */
const BUILT: Record<Lang, Record<UnitSystem, T>> = {
  en: { metric: { ...en, lang: 'en', fmt: formatters(en, 'metric') }, imperial: { ...en, lang: 'en', fmt: formatters(en, 'imperial') } },
  ru: { metric: { ...ru, lang: 'ru', fmt: formatters(ru, 'metric') }, imperial: { ...ru, lang: 'ru', fmt: formatters(ru, 'imperial') } },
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

/** The current language and unit system's strings and formatters; the component re-renders when
 *  either device setting changes. */
export function useT(): T {
  return BUILT[useLang((s) => s.lang)][useUnits((s) => s.sys)];
}

/** The same, outside a component: validation messages and toasts made in event handlers. */
export function tNow(): T {
  return BUILT[useLang.getState().lang][useUnits.getState().sys];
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
