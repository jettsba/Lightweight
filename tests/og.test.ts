import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ogRenderer } from '../server/og';

const og = ogRenderer(new URL('../server/og-font/', import.meta.url).pathname);

/** Width, height and colour type out of a PNG's header, and its pixel rows unpacked. */
function readPng(png: Buffer) {
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const w = png.readUInt32BE(16);
  const h = png.readUInt32BE(20);
  const idat = png.subarray(png.indexOf('IDAT') + 4, png.indexOf('IEND') - 8);
  return { w, h, type: png[25], raw: inflateSync(idat) };
}

describe('link previews', () => {
  it('are 1200 × 630 RGB PNGs that decode', () => {
    for (const png of [og.landing('ru', 'lightweight.lol'), og.landing('en', 'app.lightweight.lol')]) {
      const { w, h, type, raw } = readPng(png);
      expect([w, h, type]).toEqual([1200, 630, 2]);
      expect(raw.length).toBe((1200 * 3 + 1) * 630);
    }
  });

  it("set a plan's own name, in either alphabet, and do not redraw what they drew before", () => {
    const a = og.plan({ name: 'Batumi · Block 1', days: 3, exercises: 28, url: 'app.lightweight.lol/p/4055312' });
    const b = og.plan({ name: 'Сплит на массу', days: 4, exercises: 30, url: 'app.lightweight.lol/p/1234567' });
    expect(readPng(a).w).toBe(1200);
    expect(a.equals(b)).toBe(false);
    expect(og.plan({ name: 'Batumi · Block 1', days: 3, exercises: 28, url: 'app.lightweight.lol/p/4055312' })).toBe(a);
  });

  it('survive a name too long for any setting', () => {
    const long = 'Очень длинное название плана которое никак не помещается ни в три ни в четыре строки даже мелким шрифтом';
    expect(readPng(og.plan({ name: long, days: 1, exercises: 1, url: 'x' })).h).toBe(630);
  });
});
