import { describe, expect, it } from 'vitest';
import { CX, FIGURE_REF, figureFactors, figurePath, figurePoints, morph } from '../shared/figure';

const asDrawn = figureFactors({});

describe('figure', () => {
  it('stays as drawn until something is measured', () => {
    expect(Object.values(asDrawn).every((v) => v === 1)).toBe(true);
    expect(figurePath(asDrawn)).toBe(figurePath(figureFactors({ ...FIGURE_REF.m })));
  });

  it('moves each part at most 15%, however odd the reading', () => {
    const f = figureFactors({ neck: 11, shoulders: 400, waist: 79 });
    expect(f.neck).toBe(0.85);
    expect(f.shoulders).toBe(1.15);
    expect(f.waist).toBeCloseTo(79 / 80);
    expect(f.calf).toBe(1);
  });

  it('carries the arm out with the shoulders, so wide shoulders never push it into the torso', () => {
    const wide = figureFactors({ shoulders: 140 });
    // The inner edge of the upper arm moves out, the torso beside it does not.
    expect(morph(45, 146, 'arm', wide)).toBeGreaterThan(45);
    expect(morph(39, 152, 'chest', wide)).toBe(39);
  });

  it('keeps the dots on the parts they mark', () => {
    const wide = figurePoints(figureFactors({ shoulders: 140 })).find((p) => p.field === 'shoulders')!;
    const drawn = figurePoints(asDrawn).find((p) => p.field === 'shoulders')!;
    expect(wide.x).toBeGreaterThan(drawn.x);
    expect(figurePoints(asDrawn).find((p) => p.field === 'chest')!.x).toBe(CX);
  });

  it('draws a woman against a woman\'s average, and keeps her hands clear of her hips', () => {
    const f = figureFactors({ hips: 98, waist: 70 }, 'f');
    expect(f.hips).toBe(1);
    expect(f.waist).toBe(1);
    expect(figurePath(asDrawn, 'f')).not.toBe(figurePath(asDrawn, 'm'));
    // The inner edge of the hand at its lowest against the hips beside it, at the widest hips allowed.
    const wide = figureFactors({ hips: 200 }, 'f');
    // The hand's lowest inner point against the hips further down, where they are wider still.
    expect(morph(50, 232, 'arm', wide, 'f')).toBeGreaterThan(morph(39.5, 242, 'hips', wide, 'f'));
  });
});
