import { describe, expect, it } from 'vitest';
import { defaultWeight, dropWeight, roundTo, setWeights, suggest, volumeOf } from '../shared/progression';
import { ex, log, rawRpt } from './fixtures';

describe('setWeights', () => {
  it('RPT backs off 10% per set from the top set, rounded to the step', () => {
    expect(setWeights(ex('a1'), 75)).toEqual([75, 67.5, 60]);
    expect(setWeights(ex('a1'), 77.5)).toEqual([77.5, 70, 62.5]);
    expect(setWeights(ex('c1'), 20)).toEqual([20, 17.5, 15]);
  });
  it('weighted pull-ups drop 5 kg per set down to bodyweight', () => {
    expect(setWeights(ex('b1'), 10)).toEqual([10, 5, 0]);
    expect(setWeights(ex('b1'), 2.5)).toEqual([2.5, 0, 0]);
  });
  it('bodyweight lifts carry no weight', () => {
    expect(setWeights(ex('c6b'), 10)).toEqual([null, null, null]);
  });
});

describe('suggest', () => {
  it('first session starts from the program weight', () => {
    expect(suggest(ex('a1'), null)).toEqual({ kind: 'first', weight: 75 });
    expect(suggest(ex('a5b'), null)).toEqual({ kind: 'first', weight: null });
  });
  it('double progression goes up one step when every set hits the top', () => {
    const s = suggest(ex('a2'), log(20, [10, 10, 10]));
    expect(s).toMatchObject({ kind: 'go_up', weight: 25, from: 20, why: 'all_top' });
    expect(defaultWeight(s, log(20, [10, 10, 10]))).toBe(20);
  });
  it('Light on top of a full top-out still goes up one step, and says why', () => {
    expect(suggest(ex('a4'), log(22, [12, 12, 12], { feeling: 'light' }))).toMatchObject({ kind: 'go_up', weight: 24, why: 'both' });
  });
  it('Light short of the top holds: reps left in the tank are chased, not loaded', () => {
    expect(suggest(ex('a4'), log(22, [10, 9, 9], { feeling: 'light' }))).toEqual({ kind: 'hold', weight: 22, why: 'chase' });
    expect(suggest(ex('a1'), log(75, [5, 8, 10], { feeling: 'light' }, [75, 67.5, 60]))).toMatchObject({ kind: 'hold', why: 'chase' });
  });
  it('Heavy holds a topped weight once (the old 🔴)', () => {
    expect(suggest(ex('a2'), log(20, [10, 10, 10], { feeling: 'heavy' }))).toEqual({ kind: 'hold', weight: 20, why: 'heavy' });
    const after = (earlier: ReturnType<typeof log>) => ({ ...log(20, [10, 10, 10], { feeling: 'heavy' }), earlier });
    // the time before fell short, or was at another weight: this is the first top-out here
    expect(suggest(ex('a2'), after(log(20, [10, 9, 8], { feeling: 'heavy' })))).toMatchObject({ kind: 'hold', why: 'heavy' });
    expect(suggest(ex('a2'), after(log(15, [10, 10, 10], { feeling: 'heavy' })))).toMatchObject({ kind: 'hold', why: 'heavy' });
  });
  it('topping the same weight again goes up, heavy or not', () => {
    const again = { ...log(20, [10, 10, 10], { feeling: 'heavy' }), earlier: log(20, [10, 10, 10], { feeling: 'heavy' }) };
    expect(suggest(ex('a2'), again)).toEqual({ kind: 'go_up', weight: 25, from: 20, why: 'heavy_twice' });
    const rpt = { ...log(15, [6, 8, 9], { feeling: 'heavy' }, [15, 10, 5]), earlier: log(15, [6, 7, 8], {}, [15, 10, 5]) };
    expect(suggest(ex('b1'), rpt)).toMatchObject({ kind: 'go_up', weight: 17.5, why: 'heavy_twice' });
    // heavy and short of the top still just holds
    const short = { ...log(20, [10, 9, 9], { feeling: 'heavy' }), earlier: log(20, [10, 10, 10]) };
    expect(suggest(ex('a2'), short)).toMatchObject({ kind: 'hold', why: 'heavy' });
  });
  it('a set taken to failure neither tops out nor falls short; only the mark moves the weight', () => {
    const amrap = { ...ex('a2'), ranges: [[0, 0]] as [number, number][] };
    expect(suggest(amrap, log(20, [30, 28, 25]))).toEqual({ kind: 'hold', weight: 20, why: 'chase' });
    expect(suggest(amrap, log(20, [3, 2, 2]))).toEqual({ kind: 'hold', weight: 20, why: 'chase' });
    expect(suggest(amrap, log(20, [12, 11, 10], { feeling: 'light' }))).toMatchObject({ kind: 'go_up', weight: 25, why: 'light' });
    expect(suggest(amrap, log(20, [12, 11, 10], { feeling: 'heavy' }))).toEqual({ kind: 'hold', weight: 20, why: 'heavy' });
  });
  it('inside the range holds and chases reps', () => {
    expect(suggest(ex('a2'), log(20, [10, 9, 8]))).toEqual({ kind: 'hold', weight: 20, why: 'chase' });
  });
  it('first set under the range is too heavy, whatever the feeling', () => {
    expect(suggest(ex('a2'), log(20, [5, 6, 6], { feeling: 'heavy' }))).toMatchObject({ kind: 'too_heavy', weight: 15, from: 20 });
    expect(suggest(ex('a4'), log(24, [7, 7, 6]))).toMatchObject({ kind: 'too_heavy', weight: 22 });
  });
  it('RPT reads the top set: six on bench means +2.5 next time', () => {
    expect(suggest(ex('a1'), log(75, [6, 7, 9], {}, [75, 67.5, 60]))).toMatchObject({ kind: 'go_up', weight: 77.5 });
    expect(suggest(ex('a1'), log(75, [3, 7, 9], {}, [75, 67.5, 60]))).toMatchObject({ kind: 'too_heavy', weight: 72.5 });
    expect(suggest(ex('a1'), log(75, [5, 8, 10], {}, [75, 67.5, 60]))).toMatchObject({ kind: 'hold' });
  });
  it('pull-ups step the added weight', () => {
    expect(suggest(ex('b1'), log(10, [6, 8, 10], {}, [10, 5, 0]))).toMatchObject({ kind: 'go_up', weight: 12.5 });
  });
  it('bodyweight lifts ask for a harder variation once maxed', () => {
    expect(suggest(ex('c6b'), log(null, [15, 15, 15]))).toEqual({ kind: 'harder', weight: null });
  });
  it('farmer walk goes up a dumbbell step when both walks reach the distance', () => {
    const l = { ...log(24, []), sets: [{ idx: 0, weight: 24, reps: null, distance: 40, seconds: null }, { idx: 1, weight: 24, reps: null, distance: 40, seconds: null }] };
    expect(suggest(ex('a7'), l)).toMatchObject({ kind: 'go_up', weight: 26 });
  });
});

describe('drop set and volume', () => {
  it('drop set takes about 30% off', () => {
    expect(dropWeight({ ...ex('a5b'), step: 2.5 }, 25)).toBe(17.5);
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

describe('RPT back-off as a mode and a value', () => {
  it('gives exactly the weights the old hard-coded rules gave, for every Batumi RPT lift', () => {
    const old = (rule: 'pct' | 'minus5', step: number, w: number, i: number) =>
      i === 0 ? w : rule === 'minus5' ? Math.max(0, roundTo(w - 5 * i, 0.5)) : Math.max(0, roundTo(w * (1 - 0.1 * i), step));
    for (const r of rawRpt()) {
      for (let w = 0; w <= 200; w += 0.25) {
        expect(setWeights(ex(r.id), w)).toEqual(Array.from({ length: r.sets }, (_, i) => old(r.rule, r.step, w, i)));
      }
    }
  });
  it('takes any percentage or any kilograms', () => {
    const bench = ex('a1');
    expect(setWeights({ ...bench, rpt: { mode: 'pct', value: 15 } }, 100)).toEqual([100, 85, 70]);
    expect(setWeights({ ...bench, rpt: { mode: 'kg', value: 7.5 } }, 100)).toEqual([100, 92.5, 85]);
  });
});

describe('timed sets', () => {
  it('progress like reps: every set at the top of the range goes up', () => {
    const plank = { ...ex('a2'), measure: 's' as const, ranges: [[30, 60]] as [number, number][] };
    const at = (secs: number[]) => ({ ...log(20, []), sets: secs.map((s, idx) => ({ idx, weight: 20, reps: null, distance: null, seconds: s })) });
    expect(suggest(plank, at([60, 60, 60]))).toMatchObject({ kind: 'go_up' });
    expect(suggest(plank, at([60, 45, 40]))).toMatchObject({ kind: 'hold' });
    expect(volumeOf(plank, at([60, 60, 60]), null)).toBe(0);
  });
});
