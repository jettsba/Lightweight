// Link previews (Open Graph images), drawn by the server with nothing but Node: a 1200 × 630 RGB
// canvas, the loaded bar from the landing, and Tektur set from atlases drawn once in a browser
// (scripts/og-font.cjs → server/og-font). Chat apps take PNG and not SVG, hence the encoder below.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const W = 1200;
const H = 630;
type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const GROUND = hex('#0b0a09');
const FG = hex('#e9e1cd');
const MUTED = hex('#aaa294');
const ACCENT = hex('#d42a1e'); // the red the app icon's kettlebell is printed in

interface Atlas {
  px: number;
  h: number;
  base: number;
  width: number;
  glyphs: Record<string, { x: number; w: number; adv: number }>;
  alpha: Buffer;
}

const atlases = new Map<string, Atlas>();
function atlas(dir: string, name: string): Atlas {
  const hit = atlases.get(name);
  if (hit) return hit;
  const meta = JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')) as Omit<Atlas, 'alpha'>;
  const a = { ...meta, alpha: inflateSync(readFileSync(join(dir, `${name}.bin`))) };
  atlases.set(name, a);
  return a;
}

class Canvas {
  px = Buffer.alloc(W * H * 3);
  constructor(bg: RGB) {
    for (let i = 0; i < W * H; i++) this.px.set(bg, i * 3);
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, grain = 0) {
    for (let j = Math.max(0, y | 0); j < Math.min(H, (y + h) | 0); j++)
      for (let i = Math.max(0, x | 0); i < Math.min(W, (x + w) | 0); i++) {
        // A printed slab: a fixed scatter of ground showing through, the same on every render.
        const speck = grain > 0 && hash(i, j) % 1000 < grain * 1000;
        this.px.set(speck ? GROUND : c, (j * W + i) * 3);
      }
  }
  /** Text in one of the atlases, top-left at (x, y), drawn `scale` times its size. Returns the width it took. */
  text(a: Atlas, s: string, x: number, y: number, c: RGB, opacity = 1, scale = 1): number {
    let pen = x;
    const at = (gx: number, i: number, j: number) => (i < 0 || j < 0 || j >= a.h ? 0 : (a.alpha[j * a.width + gx + i] ?? 0));
    for (const ch of s) {
      const g = a.glyphs[ch] ?? a.glyphs['?'];
      if (!g) continue;
      const left = Math.round(pen - 2 * scale);
      for (let j = 0; j < Math.ceil(a.h * scale); j++) {
        const py = (y | 0) + j;
        if (py < 0 || py >= H) continue;
        for (let i = 0; i < Math.ceil(g.w * scale); i++) {
          let al: number;
          if (scale === 1) al = at(g.x, i, j) / 255;
          else {
            // the atlas pixel under this one, blended with its neighbours
            const u = (i + 0.5) / scale - 0.5, v = (j + 0.5) / scale - 0.5;
            const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
            const pick = (ii: number, jj: number) => (ii >= g.w ? 0 : at(g.x, ii, jj));
            al = ((pick(i0, j0) * (1 - fu) + pick(i0 + 1, j0) * fu) * (1 - fv) + (pick(i0, j0 + 1) * (1 - fu) + pick(i0 + 1, j0 + 1) * fu) * fv) / 255;
          }
          if (!al) continue;
          const pxl = left + i;
          if (pxl < 0 || pxl >= W) continue;
          const o = (py * W + pxl) * 3;
          const k = al * opacity;
          for (let n = 0; n < 3; n++) this.px[o + n] = Math.round(this.px[o + n]! * (1 - k) + c[n]! * k);
        }
      }
      pen += g.adv * scale;
    }
    return pen - x;
  }
  png(): Buffer {
    const raw = Buffer.alloc((W * 3 + 1) * H);
    for (let j = 0; j < H; j++) this.px.copy(raw, j * (W * 3 + 1) + 1, j * W * 3, (j + 1) * W * 3);
    const chunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length);
      const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(td));
      return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(W, 0);
    ihdr.writeUInt32BE(H, 4);
    ihdr.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

/** A fixed pseudo-random number per pixel (32-bit integer mixing, overflow-safe). */
function hash(x: number, y: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const width = (a: Atlas, s: string) => [...s].reduce((w, ch) => w + (a.glyphs[ch] ?? a.glyphs['?'])?.adv!, 0);

/** The app icon's kettlebell (server/og-font/kettlebell.json): its stipple cells, `cell` pixels each,
 *  top-left at (x, y), in the accent. Returns its size. */
interface Mark { w: number; h: number; cells: Buffer }
function kettlebell(c: Canvas, k: Mark, x: number, y: number, cell: number) {
  for (let j = 0; j < k.h; j++)
    for (let i = 0; i < k.w; i++) {
      if (!k.cells[j * k.w + i]) continue;
      const x0 = Math.round(x + i * cell), y0 = Math.round(y + j * cell);
      c.rect(x0, y0, Math.round(x + (i + 1) * cell) - x0, Math.round(y + (j + 1) * cell) - y0, ACCENT);
    }
}

/** Words into lines no wider than `max`, or null when they need more than `lines` lines. */
function wrap(a: Atlas, s: string, max: number, lines: number): string[] | null {
  const out: string[] = [];
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1];
    if (last !== undefined && width(a, `${last} ${word}`) <= max) out[out.length - 1] = `${last} ${word}`;
    else if (width(a, word) <= max) out.push(word);
    else return null;
  }
  return out.length <= lines ? out : null;
}

export interface OgRenderer {
  landing(lang: 'ru' | 'en', host: string): Buffer;
  plan(p: { name: string; days: number; exercises: number; url: string }): Buffer;
}

export function ogRenderer(fontDir: string): OgRenderer {
  const A = (n: string) => atlas(fontDir, n);
  let mark: Mark | undefined;
  const bell = () => {
    if (mark) return mark;
    const m = JSON.parse(readFileSync(join(fontDir, 'kettlebell.json'), 'utf8')) as { w: number; h: number; cells: string };
    return (mark = { w: m.w, h: m.h, cells: inflateSync(Buffer.from(m.cells, 'base64')) });
  };
  const cache = new Map<string, Buffer>();
  const remember = (key: string, make: () => Buffer) => {
    const hit = cache.get(key);
    if (hit) return hit;
    const png = make();
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    cache.set(key, png);
    return png;
  };

  return {
    landing: (lang, host) =>
      remember(`landing:${lang}:${host}`, () => {
        // the hero as a poster: the name big on top, BABY! bigger and red, the line low on the left,
        // the app's kettlebell on the right. No wordmark: the title already says it
        const c = new Canvas(GROUND);
        const k = bell(), cell = 3.4;
        kettlebell(c, k, W - 72 - k.w * cell, (H - k.h * cell) / 2, cell);
        const l = A('label');
        c.text(A('title'), 'LIGHTWEIGHT', 60, 58, FG, 1, 1.14);
        c.text(A('display'), 'BABY!', 56, 143, ACCENT, 1, 1.14);
        const [head, ...rest] = lang === 'ru'
          ? ['ТВОЙ ДНЕВНИК СИЛОВЫХ ТРЕНИРОВОК.', 'НИЧЕГО ЛИШНЕГО: ПЛАН, ВЕСА,', 'ЖУРНАЛ С ИСТОРИЕЙ — И ХАРАКТЕР.']
          : ['YOUR STRENGTH TRAINING LOG.', 'NO FLUFF: THE PLAN, THE WEIGHTS,', 'A LOG WITH HISTORY — AND GUTS.'];
        c.text(l, head!, 64, 400, FG, 1, 1.1);
        rest.forEach((line, i) => c.text(l, line, 64, 442 + i * 37, MUTED, 1, 1.1));
        c.text(l, host, 64, 560, ACCENT, 1, 1.1);
        return c.png();
      }),
    plan: (p) =>
      remember(`plan:${p.name}:${p.days}:${p.exercises}:${p.url}`, () => {
        const c = new Canvas(GROUND);
        const k = bell(), cell = 2.9;
        kettlebell(c, k, W - 80 - k.w * cell, (H - k.h * cell) / 2, cell);
        const l = A('label');
        const ru = /[а-я\u0451]/i.test(p.name);
        const name = p.name.toUpperCase();
        c.text(l, 'LIGHTWEIGHT!', 64, 56, FG);
        // The biggest setting the name fits in, at most three lines; the longest names are cut.
        let a = A('title');
        let lines = wrap(a, name, 700, 3);
        // A last line of a character or two ("BLOCK / 1") reads as a mistake: one size down instead.
        const orphan = (l: string[] | null) => !!l && l.length > 1 && l[l.length - 1]!.length <= 2;
        if (orphan(lines) && wrap(A('heading'), name, 700, 4)) lines = null;
        if (!lines) {
          a = A('heading');
          lines = wrap(a, name, 700, 4) ?? [name.slice(0, 24).trim() + '...'];
        }
        const lh = Math.round(a.px * 0.86);
        // Centred in the room between the wordmark and the line of counts.
        const top = Math.round(100 + (500 - 100 - (lines.length - 1) * lh - a.h) / 2);
        lines.forEach((line, i) => c.text(a, line, 60, top + i * lh, FG));
        const days = ru ? plural(p.days, 'ДЕНЬ', 'ДНЯ', 'ДНЕЙ') : p.days === 1 ? 'DAY' : 'DAYS';
        const ex = ru ? plural(p.exercises, 'УПРАЖНЕНИЕ', 'УПРАЖНЕНИЯ', 'УПРАЖНЕНИЙ') : p.exercises === 1 ? 'EXERCISE' : 'EXERCISES';
        c.text(l, `${p.days} ${days} · ${p.exercises} ${ex}`, 64, 528, MUTED);
        c.text(l, p.url, 64, 566, FG);
        return c.png();
      }),
  };
}

function plural(n: number, one: string, few: string, many: string): string {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}
