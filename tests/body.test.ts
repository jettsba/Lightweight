import { describe, expect, it } from 'vitest';
import { adonisSeries, fatSeries, leanSeries, navyFat } from '../shared/body';

describe('navyFat', () => {
  it('matches the Navy formula for a man', () => {
    // 167 cm, waist 78.5, neck 37: about 13.8%.
    expect(navyFat('m', 167, 78.5, 37)).toBeCloseTo(13.8, 1);
  });
  it('needs hips for a woman', () => {
    expect(navyFat('f', 155, 75, 32)).toBeNull();
    expect(navyFat('f', 155, 75, 32, 98)).toBeCloseTo(31.7, 0);
  });
  it('refuses girths that cannot be right', () => {
    expect(navyFat('m', 170, 36, 37)).toBeNull();
  });
});

describe('combined series', () => {
  const rows = [
    { measured_at: '2026-10-01T08:00:00Z', waist: 80 },
    { measured_at: '2026-10-02T08:00:00Z', shoulders: 120 },
    { measured_at: '2026-10-03T08:00:00Z', body_weight: 70 },
    { measured_at: '2026-10-04T08:00:00Z', neck: 37 },
    { measured_at: '2026-10-05T08:00:00Z', waist: 78 },
    { measured_at: '2026-10-06T08:00:00Z', body_weight: 69 },
  ];

  it('starts once both girths are known and carries the older one forward', () => {
    expect(adonisSeries(rows).map((p) => Math.round(p.value * 1000) / 1000)).toEqual([1.5, 1.538]);
  });

  it('moves body fat only on a girth, lean mass on the weight too', () => {
    expect(fatSeries(rows, 'm', 167).map((p) => p.at.slice(8, 10))).toEqual(['04', '05']);
    const lean = leanSeries(rows, 'm', 167);
    expect(lean.map((p) => p.at.slice(8, 10))).toEqual(['04', '05', '06']);
    expect(lean[2]!.value).toBeCloseTo(69 * (1 - navyFat('m', 167, 78, 37)! / 100), 5);
  });
});
