import { describe, expect, it } from 'vitest';
import { exercisesFor, nameKey, nextDay, pagesOf, weekOf } from '../shared/program';
import { plan } from './fixtures';

const local = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
};

describe('weekOf', () => {
  it('is week 1 before and on the start day', () => {
    expect(weekOf('2026-09-29', local('2026-09-27'))).toBe(1);
    expect(weekOf('2026-09-29', local('2026-09-29'))).toBe(1);
    expect(weekOf('2026-09-29', local('2026-10-05'))).toBe(1);
  });
  it('rolls every seven days and never stops', () => {
    expect(weekOf('2026-09-29', local('2026-10-06'))).toBe(2);
    expect(weekOf('2026-09-29', local('2026-11-03'))).toBe(6);
    expect(weekOf('2026-09-29', local('2026-12-20'))).toBe(12);
    expect(weekOf('2026-09-29', local('2026-12-22'))).toBe(13);
    expect(weekOf('2026-09-29', local('2027-02-01'))).toBe(18);
  });
});

describe('nextDay', () => {
  it('follows the A → B → C rotation after a logged day', () => {
    expect(nextDay(plan.days, 'A')).toBe('B');
    expect(nextDay(plan.days, 'C')).toBe('A');
  });
  it('starts at the first day when nothing is logged, whatever the weekday', () => {
    expect(nextDay(plan.days, null)).toBe('A');
    expect(nextDay(plan.days, 'Z')).toBe('A');
  });
});

describe('a static plan', () => {
  it('day A has nine exercises on seven screens', () => {
    const exs = exercisesFor(plan.exercises, 'A');
    expect(exs.map((e) => e.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5a', 'a5b', 'a6a', 'a6b', 'a7']);
    expect(pagesOf(exs).map((p) => p.map((e) => e.id))).toEqual([['a1'], ['a2'], ['a3'], ['a4'], ['a5a', 'a5b'], ['a6a', 'a6b'], ['a7']]);
  });
  it('pairs the leg press with the calf raise on day C', () => {
    const pages = pagesOf(exercisesFor(plan.exercises, 'C')).map((p) => p.map((e) => e.id));
    expect(pages[1]).toEqual(['c2', 'c2p']);
    expect(pages).toHaveLength(7);
  });
});

describe('nameKey', () => {
  it('ignores case, spacing and yo (U+0451)', () => {
    expect(nameKey('  Bench   Press ')).toBe('bench press');
    expect(nameKey('Подъ\u0451мы ног')).toBe(nameKey('подъемы НОГ'));
  });
  it('matches what migration 0006 wrote for the existing ASCII names', () => {
    for (const e of plan.exercises) expect(nameKey(e.name)).toBe(e.name.trim().toLowerCase());
  });
});
