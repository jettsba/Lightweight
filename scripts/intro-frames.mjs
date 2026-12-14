// Films the landing intro takes frame by frame, so a take is judged on real frames and not by guessing.
// It serves landing/ itself, opens /?replay&t=0 in headless Chromium at a phone's size and steps the
// clock through landing.js's scrub handle (window.__intro.seek). Out: <take>-sheet.png, a contact sheet of
// the take's key frames with their times; with --video also <take>.mp4 at 60 fps (ffmpeg).
//
//   fnm exec --using=24 node scripts/intro-frames.mjs [--video] [--out dir] [--en]
//                                                     [--size 390x844] [--dpr 2]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
const flag = k => argv.includes(k);
const OUT = resolve(opt('--out', 'intro-frames'));
const [W, H] = opt('--size', '390x844').split('x').map(Number);
const DPR = +opt('--dpr', 2);
const ROOT = resolve('landing');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.xml': 'text/xml', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = join(ROOT, p);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  try {
    let body = await readFile(file);
    if (p.endsWith('.html')) body = body.toString().replaceAll('{{APP}}', 'http://localhost').replaceAll('{{SITE}}', 'http://localhost');
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}${flag('--en') ? '/en/' : '/'}`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true });
page.on('pageerror', e => console.error('page error:', e.message));
await mkdir(OUT, { recursive: true });

const label = ms => page.evaluate(ms => {
  let b = document.getElementById('__t');
  if (!b) { b = document.createElement('b'); b.id = '__t'; Object.assign(b.style, { position: 'fixed', zIndex: 99, right: '6px', top: '6px', font: '600 13px/1 monospace', padding: '3px 5px', background: '#0b0a09', color: '#e9e1cd' }); document.body.append(b); }
  b.textContent = ms + ' ms';
}, ms);

{
  const take = 'intro';
  await page.goto(`${base}?t=0`);
  await page.waitForFunction(() => window.__intro);
  await page.evaluate(() => document.fonts.ready);
  const { end, marks } = await page.evaluate(() => ({ end: window.__intro.end, marks: window.__intro.marks }));
  const shoot = async (ms, path, withLabel) => {
    await page.evaluate(ms => window.__intro.seek(ms), ms);
    if (withLabel) await label(ms);
    await page.screenshot({ path });
  };

  // the sheet: the key frames, in a grid, each stamped with its time
  const dir = join(tmpdir(), `intro-${take}`); await rm(dir, { recursive: true, force: true }); await mkdir(dir);
  for (const [i, ms] of marks.entries()) await shoot(ms, join(dir, `${String(i).padStart(3, '0')}.png`), true);
  await page.evaluate(() => document.getElementById('__t')?.remove());
  const cols = Math.min(8, marks.length), rows = Math.ceil(marks.length / cols);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '1', '-i', join(dir, '%03d.png'),
    '-vf', `scale=${Math.round(W * .7)}:-1,pad=iw+6:ih+6:3:3:gray,tile=${cols}x${rows}`, '-frames:v', '1', join(OUT, `${take}-sheet.png`)]);

  // the film: every frame at 60 fps, the same clock the page runs on
  if (flag('--video')) {
    await rm(dir, { recursive: true, force: true }); await mkdir(dir);
    const n = Math.ceil(end / (1000 / 60)) + 30; // half a second of the landed page at the end
    for (let f = 0; f < n; f++) await shoot(f * 1000 / 60, join(dir, `${String(f).padStart(4, '0')}.png`));
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '60', '-i', join(dir, '%04d.png'),
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', join(OUT, `${take}.mp4`)]);
  }
  await rm(dir, { recursive: true, force: true });
  console.log(`${take}: ${marks.length} frames on the sheet${flag('--video') ? ', film' : ''} → ${OUT}`);
}
await browser.close();
server.close();
await writeFile(join(OUT, '.gitignore'), '*\n');
