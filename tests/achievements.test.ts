import { describe, expect, it } from 'vitest';
import { computeAchievements } from '../shared/achievements';
import { fmtDuration, parseInteger, parseNumber } from '../shared/format';
import { ex, log, past } from './fixtures';

const bench = ex('a1');
const hack = ex('a2');

describe('computeAchievements', () => {
  it('claims nothing on a first session', () => {
    expect(computeAchievements([bench], { a1: log(75, [5, 7, 9]) }, {}, false)).toEqual([]);
  });
  it('a heavier top set than ever is a PR', () => {
    const r = computeAchievements([bench], { a1: log(77.5, [5, 7, 9], {}, [77.5, 70, 62.5]) }, { a1: [past(log(75, [6, 8, 10], {}, [75, 67.5, 60]))] }, false);
    expect(r).toEqual([{ exerciseId: 'a1', nameEn: 'Bench press', kind: 'pr', detail: '75 → 77.5 kg' }]);
  });
  it('up from last time but under the best is a new weight', () => {
    const hist = [past(log(75, [6, 8, 10], {}, [75, 67.5, 60]), '2026-10-13T10:00:00Z'), past(log(80, [4, 6, 8], {}, [80, 72.5, 65]), '2026-10-06T10:00:00Z')];
    expect(computeAchievements([bench], { a1: log(77.5, [5, 7, 9], {}, [77.5, 70, 62.5]) }, { a1: hist }, false)[0]).toMatchObject({ kind: 'new_weight', detail: '75 → 77.5 kg' });
  });
  it('more total reps at the same weight is a rep PR', () => {
    const r = computeAchievements([hack], { a2: log(20, [10, 10, 10]) }, { a2: [past(log(20, [9, 9, 8]))] }, false);
    expect(r[0]).toMatchObject({ kind: 'rep_pr', detail: '30 reps at 20 kg / side' });
  });
  it('a failed first set earns no weight badge', () => {
    expect(computeAchievements([hack], { a2: log(25, [5, 5, 4]) }, { a2: [past(log(20, [10, 10, 10]))] }, false)).toEqual([]);
  });
  it('deload weeks claim nothing', () => {
    expect(computeAchievements([hack], { a2: log(25, [10, 10, 10]) }, { a2: [past(log(20, [8, 8, 8]))] }, true)).toEqual([]);
  });
});

it('pull-ups speak in added weight', () => {
  const pull = ex('b1');
  const r = computeAchievements([pull], { b1: log(15, [5, 7, 9], {}, [15, 10, 5]) }, { b1: [past(log(10, [6, 8, 10], {}, [10, 5, 0]))] }, false);
  expect(r[0]).toMatchObject({ kind: 'pr', detail: '+10 → +15 kg' });
});

describe('format', () => {
  it('formats durations and parses numbers with either decimal mark', () => {
    expect(fmtDuration(3725)).toBe('1h 02m');
    expect(fmtDuration(236)).toBe('3m 56s');
    expect(fmtDuration(41)).toBe('41s');
    expect(fmtDuration(0)).toBe('0s');
    expect(parseNumber('62,5')).toBe(62.5);
    expect(parseNumber(' 80 ')).toBe(80);
    expect(parseNumber('8o')).toBeNull();
    expect(parseInteger('12')).toBe(12);
    expect(parseInteger('1.5')).toBeNull();
  });
});
