import { describe, expect, it } from 'vitest';
import { defaultWeight, dropWeight, setWeights, suggest, volumeOf } from '../shared/progression';
import { ex, log } from './fixtures';

describe('setWeights', () => {
  it('RPT backs off 10% per set from the top set, rounded to the step', () => {
    expect(setWeights(ex('a1'), 75, false)).toEqual([75, 67.5, 60]);
    expect(setWeights(ex('a1'), 77.5, false)).toEqual([77.5, 70, 62.5]);
    expect(setWeights(ex('c1'), 20, false)).toEqual([20, 17.5, 15]);
  });
  it('weighted pull-ups drop 5 kg per set down to bodyweight', () => {
    expect(setWeights(ex('b1'), 10, false)).toEqual([10, 5, 0]);
    expect(setWeights(ex('b1'), 2.5, false)).toEqual([2.5, 0, 0]);
  });
  it('deload keeps two sets', () => {
    expect(setWeights(ex('a1'), 75, true)).toHaveLength(2);
    expect(setWeights(ex('a2'), 20, true)).toEqual([20, 20]);
  });
  it('bodyweight lifts carry no weight', () => {
    expect(setWeights(ex('c6b'), 10, false)).toEqual([null, null, null]);
  });
});

describe('suggest', () => {
  it('first session starts from the program weight', () => {
    expect(suggest(ex('a1'), null, { deload: false })).toEqual({ kind: 'first', weight: 75 });
    expect(suggest(ex('a5b'), null, { deload: false })).toEqual({ kind: 'first', weight: null });
  });
  it('double progression goes up one step when every set hits the top', () => {
    const s = suggest(ex('a2'), log(20, [10, 10, 10]), { deload: false });
    expect(s).toMatchObject({ kind: 'go_up', weight: 25, from: 20, why: 'all_top' });
    expect(defaultWeight(s, log(20, [10, 10, 10]))).toBe(20);
  });
  it('Light on top of a full top-out still goes up one step, and says why', () => {
    expect(suggest(ex('a4'), log(22, [12, 12, 12], { feeling: 'light' }), { deload: false })).toMatchObject({ kind: 'go_up', weight: 24, why: 'both' });
  });
  it('Light alone still goes up one step (the old 🟢)', () => {
    expect(suggest(ex('a4'), log(22, [10, 9, 9], { feeling: 'light' }), { deload: false })).toMatchObject({ kind: 'go_up', weight: 24, why: 'light' });
  });
  it('Heavy holds the weight (the old 🔴)', () => {
    expect(suggest(ex('a2'), log(20, [10, 10, 10], { feeling: 'heavy' }), { deload: false })).toEqual({ kind: 'hold', weight: 20, why: 'heavy' });
  });
  it('inside the range holds and chases reps', () => {
    expect(suggest(ex('a2'), log(20, [10, 9, 8]), { deload: false })).toEqual({ kind: 'hold', weight: 20, why: 'chase' });
  });
  it('first set under the range is too heavy, whatever the feeling', () => {
    expect(suggest(ex('a2'), log(20, [5, 6, 6], { feeling: 'heavy' }), { deload: false })).toMatchObject({ kind: 'too_heavy', weight: 15, from: 20 });
    expect(suggest(ex('a4'), log(24, [7, 7, 6]), { deload: false })).toMatchObject({ kind: 'too_heavy', weight: 22 });
  });
  it('RPT reads the top set: six on bench means +2.5 next time', () => {
    expect(suggest(ex('a1'), log(75, [6, 7, 9], {}, [75, 67.5, 60]), { deload: false })).toMatchObject({ kind: 'go_up', weight: 77.5 });
    expect(suggest(ex('a1'), log(75, [3, 7, 9], {}, [75, 67.5, 60]), { deload: false })).toMatchObject({ kind: 'too_heavy', weight: 72.5 });
    expect(suggest(ex('a1'), log(75, [5, 8, 10], {}, [75, 67.5, 60]), { deload: false })).toMatchObject({ kind: 'hold' });
  });
  it('pull-ups step the added weight', () => {
    expect(suggest(ex('b1'), log(10, [6, 8, 10], {}, [10, 5, 0]), { deload: false })).toMatchObject({ kind: 'go_up', weight: 12.5 });
  });
  it('bodyweight lifts ask for a harder variation once maxed', () => {
    expect(suggest(ex('c6b'), log(null, [15, 15, 15]), { deload: false })).toEqual({ kind: 'harder', weight: null });
  });
  it('farmer walk goes up a dumbbell step when both walks reach the distance', () => {
    const l = { ...log(24, []), sets: [{ idx: 0, weight: 24, reps: null, distance: 40 }, { idx: 1, weight: 24, reps: null, distance: 40 }] };
    expect(suggest(ex('a7'), l, { deload: false })).toMatchObject({ kind: 'go_up', weight: 26 });
  });
  it('deload suggests 90% of the last weight', () => {
    expect(suggest(ex('a1'), log(80, [6, 8, 10]), { deload: true })).toEqual({ kind: 'deload', weight: 72.5 });
  });
});

describe('drop set and volume', () => {
  it('drop set takes about 30% off', () => {
    expect(dropWeight(ex('a5bb'), 25)).toBe(17.5);
    expect(dropWeight(ex('a5b'), 25)).toBe(15); // 5 kg stack: 17.5 is a tie, the lighter side wins
    expect(dropWeight(ex('c5b'), 45)).toBe(30);
    expect(dropWeight(ex('c6b'), 25)).toBeNull();
  });
  it('per-side loads count both sides, added loads include bodyweight', () => {
    expect(volumeOf(ex('a2'), log(20, [10, 10, 10]), null)).toBe(1200);
    expect(volumeOf(ex('b1'), log(10, [5, 7, 10], {}, [10, 5, 0]), 70)).toBe(5 * 80 + 7 * 75 + 10 * 70);
    expect(volumeOf(ex('a7'), log(24, [1, 1]), null)).toBe(0);
  });
});
