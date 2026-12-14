// Draws the OG text atlases (server/og-font/*) from the real Tektur in a real browser, once.
// Dev only: needs the dev server (npm run dev) and playwright; the output is committed, so
// the server renders previews with nothing but Node.
//   node scripts/og-font.cjs
const { mkdirSync, writeFileSync } = require('node:fs');
const { deflateSync } = require('node:zlib');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕ\u0401ЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ0123456789 .,!?-–—·/+()&\'’:×#%«»"';
const LOWER = 'abcdefghijklmnopqrstuvwxyzабвгде\u0451жзийклмнопрстуфхцчшщъыьэюя';
const SPECS = [
  { name: 'display', weight: 900, stretch: 'condensed', px: 150, chars: UPPER },
  { name: 'title', weight: 900, stretch: 'condensed', px: 104, chars: UPPER },
  { name: 'heading', weight: 900, stretch: 'condensed', px: 72, chars: UPPER },
  { name: 'label', weight: 500, stretch: 'normal', px: 26, chars: UPPER + LOWER },
];
const OUT = join(__dirname, '..', 'server', 'og-font');

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage();
  await p.goto(`${process.env.DEV ?? 'http://localhost:5173'}/design/og/atlas.html`);
  const atlases = await p.evaluate((s) => window.buildAtlas(s), SPECS);
  await b.close();
  mkdirSync(OUT, { recursive: true });
  for (const a of atlases) {
    writeFileSync(join(OUT, `${a.name}.bin`), deflateSync(Buffer.from(a.alpha), { level: 9 }));
    const { alpha, ...meta } = a;
    writeFileSync(join(OUT, `${a.name}.json`), JSON.stringify(meta));
    console.log(`${a.name}: ${a.width}×${a.h}, ${Object.keys(a.glyphs).length} glyphs`);
  }
})();
