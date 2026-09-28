import { describe, expect, it } from 'vitest';
import { exercisesFor, nextDay, pagesOf, programWeek, weekOf } from '../shared/program';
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

describe('programWeek', () => {
  it('starts the plan over once it runs out', () => {
    expect(programWeek(1, 12)).toBe(1);
    expect(programWeek(12, 12)).toBe(12);
    expect(programWeek(13, 12)).toBe(1);
    expect(programWeek(18, 12)).toBe(6);
    expect(programWeek(24, 12)).toBe(12);
  });
});

describe('nextDay', () => {
  it('follows the A → B → C rotation after a logged day', () => {
    expect(nextDay(plan.days, 'A', local('2026-10-01'))).toBe('B');
    expect(nextDay(plan.days, 'C', local('2026-10-01'))).toBe('A');
  });
  it('uses the program weekday when nothing is logged yet', () => {
    expect(nextDay(plan.days, null, local('2026-09-29'))).toBe('A'); // Tue
    expect(nextDay(plan.days, null, local('2026-10-01'))).toBe('B'); // Thu
    expect(nextDay(plan.days, null, local('2026-10-03'))).toBe('C'); // Sat
    expect(nextDay(plan.days, null, local('2026-09-27'))).toBe('A'); // Sun
  });
});

describe('days and blocks', () => {
  it('day A in block 1 has nine exercises on seven screens', () => {
    const exs = exercisesFor(plan.exercises, 'A', 1);
    expect(exs.map((e) => e.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5a', 'a5b', 'a6a', 'a6b', 'a7']);
    expect(pagesOf(exs).map((p) => p.map((e) => e.id))).toEqual([['a1'], ['a2'], ['a3'], ['a4'], ['a5a', 'a5b'], ['a6a', 'a6b'], ['a7']]);
  });
  it('block 2 swaps the secondary lifts and keeps the anchors', () => {
    const ids = exercisesFor(plan.exercises, 'A', 7).map((e) => e.id);
    expect(ids).toEqual(['a1', 'a2', 'a3b', 'a4b', 'a5ab', 'a5bb', 'a6ab', 'a6b', 'a7']);
  });
  it('pairs the leg press with the calf raise on day C', () => {
    const pages = pagesOf(exercisesFor(plan.exercises, 'C', 1)).map((p) => p.map((e) => e.id));
    expect(pages[1]).toEqual(['c2', 'c2p']);
    expect(pages).toHaveLength(7);
  });
  it('every day has the same exercise count in both blocks', () => {
    for (const d of ['A', 'B', 'C']) {
      expect(exercisesFor(plan.exercises, d, 1)).toHaveLength(exercisesFor(plan.exercises, d, 8).length);
    }
  });
});
