import type { BodyField, Sex } from './types';

/** The figure on the body tab: a front view drawn symmetric by construction, the right half as
 *  (dx, y) from the centre line and mirrored for the left. A man by default, built for a lifter —
 *  delts wide, waist in, quads full — and a woman when the profile says so. Each point names the part it belongs to, so the figure can lean towards the
 *  person's own measurements. */
export const CX = 190;

type Part =
  | 'fixed' | 'neck' | 'trap' | 'shoulders' | 'arm' | 'pit' | 'chest' | 'chestWaist' | 'waist'
  | 'waistHips' | 'hips' | 'hipsThigh' | 'thigh' | 'knee' | 'calf';

const HALF_M: [number, number, Part][] = [
  [0, 14, 'fixed'], [12, 16, 'fixed'], [18, 25, 'fixed'], [19, 39, 'fixed'], [16, 51, 'fixed'], [10, 60, 'fixed'],
  [9, 68, 'neck'], [14, 76, 'neck'],
  [32, 82, 'trap'], [50, 88, 'shoulders'], [65, 100, 'shoulders'], [72, 115, 'arm'],
  [76, 134, 'arm'], [77, 152, 'arm'], [72, 170, 'arm'],
  [69, 186, 'arm'], [71, 204, 'arm'], [67, 220, 'arm'], [59, 232, 'arm'],
  [53, 228, 'arm'], [54, 208, 'arm'], [51, 188, 'arm'], [47, 166, 'arm'], [45, 146, 'arm'],
  [42, 138, 'pit'], [39, 152, 'chest'], [32, 176, 'chestWaist'], [28, 196, 'waist'],
  [32, 214, 'waistHips'], [40, 232, 'hips'], [43, 250, 'hips'],
  [50, 268, 'hipsThigh'], [48, 292, 'thigh'], [42, 314, 'thigh'],
  [36, 332, 'knee'], [34, 346, 'knee'],
  [39, 362, 'calf'], [36, 386, 'calf'],
  [28, 408, 'fixed'], [30, 420, 'fixed'], [36, 426, 'fixed'], [34, 434, 'fixed'],
  [12, 434, 'fixed'], [12, 420, 'fixed'], [15, 396, 'fixed'], [13, 368, 'fixed'], [11, 340, 'fixed'], [11, 312, 'fixed'],
  [9, 286, 'fixed'], [5, 262, 'fixed'], [0, 256, 'fixed'],
];

/** A woman, in the same style as the man. */
const HALF_F: [number, number, Part][] = [
  // The man's head a touch smaller, on a slimmer neck.
  [0, 15, 'fixed'], [11, 17, 'fixed'], [17, 25, 'fixed'], [18, 38, 'fixed'], [15, 50, 'fixed'], [10, 59, 'fixed'],
  [8, 66, 'neck'], [10, 76, 'neck'],
  // Sloping shoulders, slender arms that hang close and stop clear of the hips.
  [22, 86, 'trap'], [36, 95, 'shoulders'], [44, 105, 'shoulders'], [49, 115, 'arm'],
  [51, 132, 'arm'], [52, 150, 'arm'], [53, 166, 'arm'], [55, 184, 'arm'], [58, 202, 'arm'], [59, 216, 'arm'],
  [58, 228, 'arm'], [55, 236, 'arm'],
  [50, 232, 'arm'], [50, 216, 'arm'], [48, 200, 'arm'], [45, 184, 'arm'], [42, 168, 'arm'], [39, 150, 'arm'],
  // Bust, a waist that curves in, hips as wide as the shoulders, widest low.
  [35, 132, 'pit'], [37, 146, 'chest'], [34, 160, 'chestWaist'], [30, 176, 'chestWaist'], [28, 190, 'waist'],
  [30, 206, 'waistHips'], [35.5, 224, 'hips'], [39.5, 242, 'hips'], [41, 256, 'hips'],
  // Thighs that meet higher up, slim knees and calves, small feet.
  [40.5, 272, 'hipsThigh'], [38.5, 294, 'thigh'], [34, 316, 'thigh'],
  [29, 336, 'knee'], [27.5, 348, 'knee'],
  [31, 364, 'calf'], [29, 386, 'calf'],
  [21, 410, 'fixed'], [22, 420, 'fixed'], [26, 427, 'fixed'], [24, 434, 'fixed'],
  [10, 434, 'fixed'], [10, 420, 'fixed'], [12, 396, 'fixed'], [11, 368, 'fixed'], [9, 346, 'fixed'], [8, 316, 'fixed'],
  [5, 294, 'fixed'], [2, 280, 'fixed'], [0, 276, 'fixed'],
];

export type FigureField = 'neck' | 'shoulders' | 'chest' | 'arm' | 'waist' | 'hips' | 'thigh' | 'calf';
export type Factors = Record<FigureField, number>;

/** The girths each figure is drawn at, in cm: an average lifter of that sex. */
export const FIGURE_REF: Record<Sex, Factors> = {
  m: { neck: 38, shoulders: 118, chest: 100, arm: 34, waist: 80, hips: 96, thigh: 56, calf: 37 },
  f: { neck: 32, shoulders: 100, chest: 90, arm: 28, waist: 70, hips: 98, thigh: 56, calf: 35 },
};
/** How far a part may move from the drawing: enough to see, never a caricature. */
export const FIGURE_SPAN = 0.15;

/** Each part's width against the drawing, from the latest girths; a part never measured stays as drawn. */
export function figureFactors(body: Partial<Record<BodyField, number | null | undefined>>, sex: Sex = 'm'): Factors {
  const out = {} as Factors;
  const ref = FIGURE_REF[sex];
  for (const k of Object.keys(ref) as FigureField[]) {
    const v = body[k];
    out[k] = typeof v === 'number' && v > 0 ? Math.min(1 + FIGURE_SPAN, Math.max(1 - FIGURE_SPAN, v / ref[k])) : 1;
  }
  return out;
}

/** Where the arm's middle runs, as drawn: the arm moves out with the shoulders and thickens
 *  about this line, so it never grows into the torso. */
const ARM_MID: Record<Sex, [number, number][]> = {
  m: [[115, 61], [146, 61], [170, 60], [206, 62], [232, 56]],
  f: [[115, 44], [146, 45.5], [170, 47.5], [206, 53], [232, 53]],
};
/** The inner edge of the leg, as drawn: the leg thickens outward from it. */
const LEG_IN: Record<Sex, [number, number][]> = {
  m: [[262, 5], [286, 9], [312, 11], [340, 11], [368, 13], [396, 15]],
  f: [[276, 0], [280, 2], [294, 5], [316, 8], [346, 9], [368, 11], [396, 12]],
};

function along(line: [number, number][], y: number): number {
  if (y <= line[0]![0]) return line[0]![1];
  for (let i = 1; i < line.length; i++) {
    const [y1, x1] = line[i]!;
    if (y <= y1) {
      const [y0, x0] = line[i - 1]!;
      return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
    }
  }
  return line[line.length - 1]![1];
}

/** One point of the right half, moved for the person's measurements. */
export function morph(dx: number, y: number, part: Part, f: Factors, sex: Sex = 'm'): number {
  const mid = (a: number, b: number) => (a + b) / 2;
  switch (part) {
    case 'fixed':
      return dx;
    case 'neck':
      return dx * f.neck;
    case 'trap':
      return dx * mid(f.neck, f.shoulders);
    case 'shoulders':
      return dx * f.shoulders;
    case 'arm': {
      const c = along(ARM_MID[sex], y);
      return c * f.shoulders + (dx - c) * f.arm;
    }
    case 'pit':
    case 'chest':
      return dx * f.chest;
    case 'chestWaist':
      return dx * mid(f.chest, f.waist);
    case 'waist':
      return dx * f.waist;
    case 'waistHips':
      return dx * mid(f.waist, f.hips);
    case 'hips':
      return dx * f.hips;
    case 'hipsThigh':
    case 'thigh':
    case 'knee':
    case 'calf': {
      const k = part === 'hipsThigh' ? mid(f.hips, f.thigh) : part === 'thigh' ? f.thigh : part === 'knee' ? mid(f.thigh, f.calf) : f.calf;
      const i = along(LEG_IN[sex], y);
      return i + (dx - i) * k;
    }
  }
}

/** The outline as an SVG path. */
export function figurePath(f: Factors, sex: Sex = 'm'): string {
  const half = (sex === 'f' ? HALF_F : HALF_M).map(([dx, y, part]) => [morph(dx, y, part, f, sex), y] as const);
  const right = half.map(([dx, y]) => `${(CX + dx).toFixed(1)} ${y}`);
  const left = [...half].reverse().slice(1, -1).map(([dx, y]) => `${(CX - dx).toFixed(1)} ${y}`);
  return `M${[...right, ...left].join(' L')} Z`;
}

/** The tap points, riding on the outline they mark. */
type Dot = { field: FigureField; dx: number; y: number; part: Part; side: 'l' | 'r'; mirror?: boolean };
const DOTS: Record<Sex, Dot[]> = {
  m: [
    { field: 'neck', dx: 0, y: 70, part: 'fixed', side: 'l' },
    { field: 'shoulders', dx: 58, y: 96, part: 'shoulders', side: 'r' },
    { field: 'chest', dx: 0, y: 128, part: 'fixed', side: 'l' },
    { field: 'arm', dx: 74, y: 150, part: 'arm', side: 'r' },
    { field: 'waist', dx: 0, y: 194, part: 'fixed', side: 'l' },
    { field: 'hips', dx: 0, y: 232, part: 'fixed', side: 'r' },
    { field: 'thigh', dx: 30, y: 282, part: 'thigh', side: 'l', mirror: true },
    { field: 'calf', dx: 36, y: 372, part: 'calf', side: 'r' },
  ],
  f: [
    { field: 'neck', dx: 0, y: 70, part: 'fixed', side: 'l' },
    { field: 'shoulders', dx: 42, y: 103, part: 'shoulders', side: 'r' },
    { field: 'chest', dx: 0, y: 142, part: 'fixed', side: 'l' },
    { field: 'arm', dx: 50, y: 152, part: 'arm', side: 'r' },
    { field: 'waist', dx: 0, y: 194, part: 'fixed', side: 'l' },
    { field: 'hips', dx: 0, y: 250, part: 'fixed', side: 'r' },
    { field: 'thigh', dx: 24, y: 298, part: 'thigh', side: 'l', mirror: true },
    { field: 'calf', dx: 28, y: 372, part: 'calf', side: 'r' },
  ],
};

export function figurePoints(f: Factors, sex: Sex = 'm'): { field: FigureField; x: number; y: number; side: 'l' | 'r' }[] {
  return DOTS[sex].map((d) => {
    const dx = morph(d.dx, d.y, d.part, f, sex);
    return { field: d.field, x: CX + (d.mirror ? -dx : dx), y: d.y, side: d.side };
  });
}
