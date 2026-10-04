import { describe, expect, it } from 'vitest';
import { fmtKg } from '../shared/format';
import {
  cmToIn, fmtLength, fmtWeight, inToCm, kgToLb, lbToKg, parseLengthCm, parseWeightKg, parseWeightNear,
} from '../src/lib/units';

describe('metric is untouched', () => {
  it('formats weight and length exactly as the app always did', () => {
    for (const n of [0, 60, 62.5, 77.25, 104.5, 400]) {
      expect(fmtWeight(n, 'metric')).toBe(fmtKg(n));
      expect(fmtLength(n, 'metric')).toBe(fmtKg(n));
    }
  });

  it('parses metric input as the number itself', () => {
    expect(parseWeightKg('62,5', 'metric')).toBe(62.5);
    expect(parseLengthCm('180', 'metric')).toBe(180);
    expect(parseWeightKg('', 'metric')).toBeNull();
    expect(parseWeightKg('x', 'metric')).toBeNull();
  });
});

describe('imperial conversion', () => {
  it('uses the exact legal factors', () => {
    expect(kgToLb(1)).toBeCloseTo(2.2046226, 6);
    expect(lbToKg(1)).toBeCloseTo(0.45359237, 8);
    expect(cmToIn(2.54)).toBeCloseTo(1, 9);
    expect(inToCm(1)).toBeCloseTo(2.54, 9);
  });

  it('shows one decimal in pounds and inches', () => {
    expect(fmtWeight(60, 'imperial')).toBe('132.3');
    expect(fmtWeight(100, 'imperial')).toBe('220.5');
    expect(fmtLength(180, 'imperial')).toBe('70.9');
  });

  it('reads typed pounds and inches back to metric', () => {
    expect(parseWeightKg('132.3', 'imperial')).toBeCloseTo(60.01, 2);
    expect(parseLengthCm('70.9', 'imperial')).toBeCloseTo(180.09, 2);
  });

  it('round-trips a displayed value without drifting on repeated views', () => {
    // Store kg → show lb → the shown number re-shows identically, however many times.
    const kg = 62.5;
    const shown = fmtWeight(kg, 'imperial');
    expect(fmtWeight(parseWeightKg(shown, 'imperial')!, 'imperial')).toBe(shown);
  });

  it('converts a difference the same way (no offset)', () => {
    // A trend delta is a difference, so the plain factor applies — 0.5 kg reads as 1.1 lb.
    expect(fmtWeight(0.5, 'imperial')).toBe('1.1');
  });
});

describe('a weight left as shown', () => {
  it('reads back as the kilograms it came from, so nothing looks changed', () => {
    for (const kg of [20, 22.5, 61.25, 75, 77.5, 102.5]) expect(parseWeightNear(fmtWeight(kg, 'imperial'), 'imperial', [null, kg])).toBe(kg);
    // A number typed by hand is still read as typed.
    expect(parseWeightNear('170', 'imperial', [75])).toBeCloseTo(77.11, 2);
  });
});
