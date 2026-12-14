const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const APP = document.querySelector('meta[name="lw:app"]').content;

/* ── language: each page is written in its own; the script needs it only for what it builds ── */
const lang = html.lang === 'en' ? 'en' : 'ru';
const L = (ru, en) => (lang === 'en' ? en : ru);
const NEXT = { ru: { hero: 'ЧТО ВНУТРИ', n2: 'ВЕС', n3: 'ЖУРНАЛ', n4: 'ТЕЛО', n5: 'ПОДЕЛИТЬСЯ', n6: 'СТАРТ' },
               en: { hero: 'INSIDE', n2: 'WEIGHT', n3: 'LOG', n4: 'BODY', n5: 'SHARE', n6: 'START' } };
// the switch goes to the other page and remembers the choice, so `/` stops guessing (server/hosts.ts reads lw_lang)
$$('.lsw').forEach(b => (b.onclick = () => {
  const to = lang === 'en' ? 'ru' : 'en';
  document.cookie = `lw_lang=${to}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
  location.href = to === 'en' ? '/en/' : '/';
}));

/* ── hero: LIGHTWEIGHT fills the column ──────────────── */
function fit() {
  const words = $('#words'), l1 = $('#l1');
  words.style.setProperty('--hw', '100px');
  const w = l1.offsetWidth, z = parseFloat(getComputedStyle($('#app')).zoom) || 1;
  const hw = Math.min((100 * words.clientWidth) / w, (innerHeight / z) * (innerWidth >= 1024 ? 0.16 : 0.13)) + 'px';
  words.style.setProperty('--hw', hw);
}
fit(); document.fonts.ready.then(fit); addEventListener('resize', fit);

/* ── the load: the pyramid, real plate sizes ─────────── */
// t = thickness, d = diameter, both in units of the 450 mm plate
const PLATE = { 25: { t: .15, d: 1 }, 20: { t: .125, d: 1 }, 15: { t: .1, d: .89 }, 10: { t: .08, d: .72 }, 5: { t: .06, d: .51 } };
// three beats, inner plate first; red marks the change plates
const LOAD = { beats: [[25, 25, 25], [20, 20], [15, 10, 5]] };
(function buildLoad() {
  const sleeve = $('#sleeve'), hotKg = [15, 10, 5];
  let span = .06; // the lock
  LOAD.beats.flat().forEach(kg => {
    const { t, d } = PLATE[kg]; span += t;
    const el = document.createElement('span');
    el.className = 'plate' + (hotKg.includes(kg) ? ' hot' : '') + (t < .07 ? ' thin' : '');
    el.style.setProperty('--t', t); el.style.setProperty('--d', d);
    // plates carry no numbers: the iron speaks for itself
    sleeve.appendChild(el);
  });
  const lock = document.createElement('span'); lock.className = 'plate lock'; sleeve.appendChild(lock);
  $('#rig').style.setProperty('--span', span.toFixed(3));
})();

/* ── the intro ───────────────────────────────────────────
   The bar is loaded in three beats, each a stack shoved home as one with its word, read the way Coleman says
   the line (design/landing-motion.md): the 25s and LIGHT, a catch of breath and the 20s creeping on into
   WEIGHT, a held silence, then BABY! in two blows, BA as the change plates go home and BY! as the loaded bar
   slams the floor on the red frame. Every hit squirts slivers out of the stack's face and seams; the
   words are punched into the page. Plates are slid on, never thrown; every hit bends the bar a little more and
   sinks the page for good. The whole thing is a pure function of one clock: pose(t) is the frame, the specks
   included (each worked out from a seed, not stepped), so ?t=1234 holds any frame (scripts/intro-frames.mjs
   films it) and ?slow=4 plays at a quarter speed. */
let introOn = html.classList.contains('intro');
(function () {
  const arg = k => (location.search.match(new RegExp(`[?&]${k}=([\\w.]+)`)) || [])[1];
  if (!introOn) return;

  const hero = $('#hero'), stage = $('#hero > .in'), rig = $('#rig');
  const plates = $$('.plate', hero), words = $$('.w', hero);
  const hd = $('#hd'), ft = $('#ft'), desc = $('.desc', hero);
  const skipEl = $('#skip');
  hero.append(skipEl); // the page takes the hits; the skip line stays put
  const SCRUB = arg('t') != null, SLOW = Math.max(1, +arg('slow') || 1);
  const SAG = parseFloat(getComputedStyle(rig).getPropertyValue('--sag')) || -.35;
  const Z = parseFloat(getComputedStyle($('#app')).zoom) || 1;

  /* ── tools ── */
  const FR = 1000 / 60;
  // a seeded hash: the same frame always comes out the same, so two looks at it agree
  const rnd = (n, s) => {
    let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s + 1, 0xc2b2ae35);
    h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 15;
    return ((h >>> 0) / 4294967296) * 2 - 1;
  };
  // a hit along gravity: two frames down, two frames back up a third, then dead. No ringing.
  const thud = (t, t0, a) => (t < t0 ? 0 : t < t0 + 2 * FR ? a : t < t0 + 4 * FR ? -a * .35 : 0);
  const sum = a => a.reduce((x, y) => x + y, 0);

  /* ── the score: when each stack seats ── */
  const N = plates.length, B = LOAD.beats.map(b => b.length);           // 3, 2, 3 (+ the lock, which rides with the last)
  const KG = LOAD.beats.flat().concat(2.5), TOT = sum(KG);
  // each beat goes on as one stack: it hangs at the sleeve end, then is shoved home and its word lands on the hit.
  // The beats are read the way Coleman says it: LIGHT, and with only a catch of breath (LIGHTWEIGHT is one
  // word) the next stack is already creeping on, slow at first and gathering, into WEIGHT; then a real silence, the held breath; and BABY! in two
  // blows, BA (the last stack home) and a beat later BY! (the loaded bar slams the floor), the longest and loudest.
  const GRP = plates.map((_, i) => (i < B[0] ? 0 : i < B[0] + B[1] ? 1 : 2)), FIRST = [0, B[0], B[0] + B[1]];
  const HIT = [700, 1040, 1940], SHOW = [240, 740, 1400], GO = [480, 790, 1790], BY = 2060, SINK = 10;
  const PUSH = [u => u * u, u => u * u * u, u => u * u];               // rammed, crept, rammed
  const SEAT = plates.map((_, i) => HIT[GRP[i]]);
  const seq = plates.map((_, i) => {
    const g = GRP[i], q = plates[FIRST[g]], d = q.offsetLeft + q.offsetWidth * .55; // the stack's inner plate starts at the sleeve end
    return { d, g, from: SHOW[g], go: GO[g] };
  });
  // the hits: LIGHT, WEIGHT, BA, BY!
  const EV = HIT.map((t, k) => ({ t, i: FIRST[k], lvl: k + 1 })).concat({ t: BY, i: FIRST[2], lvl: 4 });

  // [amplitude px, frames] of the jolt per hit; BY! is the one long rumble, half a second to die
  const SHAKE = [[0, 0], [7, 9], [9, 10], [10, 9], [22, 34]];

  /* ── where things are: measured flat, so a speck is born where the iron rests ── */
  let G = null;
  function measure() {
    const els = [stage, rig, ...plates, ...words], keep = els.map(el => el.style.transform);
    els.forEach(el => { el.style.transform = 'none'; });
    const pr = plates.map(p => p.getBoundingClientRect()), wr = words.map(w => w.getBoundingClientRect());
    els.forEach((el, i) => { el.style.transform = keep[i]; });
    G = { pr, wr, H: pr[0].height, hd: hd.offsetHeight, ft: ft.offsetHeight };
    BURSTS = null;
  }

  /* ── what the hits throw: force, not confetti ──
     Every speck is a hard sliver drawn from where it was a frame ago to where it is now, so its length is its
     speed. They leave at speed, the air kills them within a fifth of a second, and they go out flat along the
     plane of the hit, never floating up: the stack's outer face squirts back the way it came, fanned from its
     middle; the seam where the stack meets the iron already on squirts up and down out of its two ends, the air
     crushed out from between the plates; the landing word squirts dust out sideways along its foot. On BY! the
     whole load clangs on the sleeve: the seams squirt from the collar outwards a frame and a half apart, the outer face throws the biggest fan, and
     BABY! kicks its dust again. Among the slivers of the face fans ride a few chunks, thick, slow and heavy, so
     not every speck weighs the same. One ink per burst (the word's own), so red and cream never mix into
     confetti. Harder with every hit (×1, ×1.9, ×3.4, BY! ×4.4).
     Pure functions of the clock and a seed; sizes and speeds scale with the plates (S = 1 at a 170 px plate). */
  const PI = Math.PI, UP = -PI / 2, DOWN = PI / 2;
  let BURSTS = null;
  function bursts() {
    const L = [], S = G.H / 170;
    // a burst: n slivers born along (x0,y0)-(x1,y1); dir(p, r) is the angle of the one born at p ∈ [0, 1];
    // splay: the ones born out at the ends go fastest, the dust squeezed out from under a foot
    const add = (t, x0, y0, x1, y1, n, v, dir, o = {}) => L.push({ t, x0, y0, x1, y1, n: Math.round(n), v: v * S, dir,
      g: (o.g ?? 1400) * S, k: o.k ?? 9, life: o.life ?? [.14, .3], w: (o.w ?? [1.5, 2.5]).map(z => z * Math.max(1, S)),
      ink: o.ink ?? 'fg', splay: !!o.splay, jy: (o.jy ?? 0) * S, chunk: o.chunk ?? 0, seed: L.length + 1 });
    // the outer face of the plate `pr`, fanned from its middle, back the way the stack came
    const face = (t, pr, hit) => add(t, pr.left, pr.top + pr.height * .08, pr.left, pr.bottom - pr.height * .08,
      10 + 9 * hit, 900 + 380 * hit, (p, r) => PI + (.5 - p) * .9 + r * .16, { w: [1, 2], chunk: .12 });
    // the seam between plate i and the iron inside it (plate i - 1, or the collar for the first): out of its top
    // end and its bottom end, along the faces, leaning a little back the way the stack came
    const seam = (t, i, n, v) => {
      const inn = G.pr[i], prev = i ? G.pr[i - 1] : inn, sx = inn.right, o = { w: [1, 2], g: 900, life: [.12, .26] };
      const top = Math.max(inn.top, prev.top), bot = Math.min(inn.bottom, prev.bottom);
      add(t, sx, top, sx, top, n, v, (p, r) => UP - .22 + r * .3, o);
      add(t, sx, bot, sx, bot, n, v, (p, r) => DOWN + .22 + r * .3, o);
    };
    // born across a band, not on one line, and kicked up at a spread of angles, so it never reads as an underline
    const dust = (t, wr, hit, ink) => add(t, wr.left, wr.bottom - wr.height * .1, wr.right, wr.bottom - wr.height * .1,
      10 + 8 * hit, 520 + 260 * hit, (p, r) => (p < .5 ? PI + .42 : -.42) + r * .26, { g: 1300, ink, splay: true, jy: 9 });
    EV.forEach(e => {
      const l = e.lvl, k = l - 1, hit = [0, 1, 1.9, 3.4, 4.4][l];
      if (l < 4) {
        face(e.t, G.pr[(k < 2 ? FIRST[k + 1] : N) - 1], hit);
        seam(e.t, FIRST[k], 4 + 4 * hit, 700 + 300 * hit);
        dust(e.t, G.wr[k], hit, k === 2 ? 'acc' : 'fg');
      } else {
        face(e.t, G.pr[N - 1], hit);
        // the clang runs out through the load: the collar seam first, each stack's a frame and a half later
        FIRST.forEach((i, j) => seam(e.t + j * 1.5 * FR, i, 12 - 2 * j, 1600));
        dust(e.t, G.wr[2], 2.4, 'acc');
      }
    });
    return L;
  }
  const css = k => getComputedStyle(html).getPropertyValue(k).trim();
  const INK = { fg: css('--fg'), acc: css('--accent'), mut: css('--muted'), ground: css('--ground') };
  const fx = document.createElement('canvas');
  fx.className = 'fx'; fx.setAttribute('aria-hidden', 'true'); document.body.append(fx);
  const DPR = Math.min(devicePixelRatio || 1, 2), ctx = fx.getContext('2d');
  fx.width = Math.round(innerWidth * DPR); fx.height = Math.round(innerHeight * DPR);
  const TRAIL = FR / 1000; // a sliver runs from where it was a frame ago
  function draw(s, fade) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (!BURSTS) BURSTS = bursts();
    const ko = s >= BY && s < BY + 160, red = ko ? INK.ground : INK.acc;   // on the red frame the red specks print black
    ctx.lineCap = 'butt';
    for (const b of BURSTS) {
      if (s < b.t) continue;
      const born = (s - b.t) / 1000;
      for (let j = 0; j < b.n; j++) {
        const r = q => rnd(j, b.seed * 16 + q), u = q => (r(q) + 1) / 2;
        const max = b.life[0] + (b.life[1] - b.life[0]) * u(0);
        if (born > max) continue;
        const p = u(1), x0 = b.x0 + (b.x1 - b.x0) * p, y0 = b.y0 + (b.y1 - b.y0) * p + b.jy * r(6);
        const chunk = u(7) < b.chunk; // a chunk: thick, slow, heavy
        const a = b.dir(p, r(2)), v = b.v * (.35 + .65 * u(3)) * (b.splay ? .35 + Math.abs(2 * p - 1) : 1) * (chunk ? .5 : 1);
        const vx = Math.cos(a) * v, vy = Math.sin(a) * v, kk = b.k * (.8 + .4 * u(4)), g = b.g * (chunk ? 2.2 : 1);
        const at = t => { const e1 = (1 - Math.exp(-kk * t)) / kk; return [x0 + vx * e1, y0 + vy * e1 + g * (t - e1) / kk]; };
        const [hx, hy] = at(born), [tx, ty] = at(Math.max(0, born - TRAIL));
        const w = (b.w[0] + (b.w[1] - b.w[0]) * u(5)) * (chunk ? 2.4 : 1);
        ctx.globalAlpha = (born / max < .7 ? 1 : .5) * fade;
        if (Math.hypot(hx - tx, hy - ty) < w) {
          ctx.fillStyle = b.ink === 'acc' ? red : INK.fg;
          ctx.fillRect(hx - w / 2, hy - w / 2, w, w);
        } else {
          ctx.strokeStyle = b.ink === 'acc' ? red : INK.fg; ctx.lineWidth = w;
          ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // then the interface is printed in: the header drops from the top, the line under the bar and the buttons
  // come up from the bottom, slamming home like the plates (t², a dead stop), on twos (a new position every
  // other frame, which reads as film and not as 8-bit) while the page's grain fills them in, 18 → 50 → 86 % → solid
  const UI0 = 2760, UIN = 200, UI1 = UI0, END = UI1 + UIN + 2 * FR;
  const GRAIN = ['url(/img/grain-w-18.png)', 'url(/img/grain-w-50.png)', 'url(/img/grain-w-86.png)', 'none'];
  function reveal(w, from) {
    if (w < from) return null;
    const u = Math.min(1, (Math.floor((w - from) / (2 * FR)) * 2 * FR) / UIN);
    return { off: 1 - u * u, mask: GRAIN[Math.min(3, Math.floor(u * 4))] };
  }

  /* ── the frame at time w ── */
  function cam(w) {
    let x = 0, y = 0;
    EV.forEach((e, n) => {
      const [a, f] = SHAKE[e.lvl], w0 = e.t;
      if (!a) return;
      if (!f) { y += thud(w, w0, a); return; }
      const k = Math.floor((w - w0) / FR);
      if (k < 0 || k >= f) return;
      const d = a * (1 - k / f) ** 1.6;                                   // the first frame goes down, with the load
      x += .45 * d * rnd(k, 50 + n); y += k ? d * rnd(k, 70 + n) : d;
    });
    return [x, y];
  }
  function pose(w) {
    const s = w;
    const pl = seq.map((q, i) => {
      if (s < q.from) return null;
      if (s < q.go) return { x: -q.d, y: 0 };
      if (s < SEAT[i]) return { x: -q.d * (1 - PUSH[q.g]((s - q.go) / (SEAT[i] - q.go))), y: 0 };
      return { x: 0, y: 0 };
    });
    const load = sum(KG.map((kg, i) => (s >= SEAT[i] ? kg : 0))) / TOT;
    let rot = SAG * load, ry = 0;
    EV.forEach(e => { rot += thud(s, e.t, SAG * [0, 1.3, 1.6, 1.6, 2.8][e.lvl]); ry += thud(s, e.t, [0, 4, 5, 5, 11][e.lvl]); });
    // the creep into WEIGHT: the bar hums under the shove, rising until it lands
    if (s >= GO[1] && s < HIT[1]) ry += 1.2 * ((s - GO[1]) / (HIT[1] - GO[1])) * rnd(Math.floor(s / FR), 90);
    const [cx, cy] = cam(w);
    // the words are punched into the page: a hair big on the hit, home in three frames
    const wv = HIT.map(h => s >= h), wt = HIT.map(h => { const f = Math.floor((s - h) / FR); return f >= 0 && f < 3 ? `scale(${[1.16, 1.06, 1.02][f]})` : ''; });
    const ko = w >= BY && w < BY + 160;
    return { w, s, cx, sy: -SINK + Math.round(6 * load) + (s >= BY ? 4 : 0) + cy, ry, rot, plates: pl, words: wv, wt, ko,
      top: reveal(w, UI0), low: reveal(w, UI1), fade: w > UI1 + 60 ? .18 : w > UI0 ? .5 : 1 };
  }
  const marks = [...new Set([0, 380, ...EV.flatMap(e => {
    const w0 = Math.round(e.t);
    if (e.lvl === 4) return [w0 - 60, w0, w0 + 17, w0 + 50, w0 + 130, w0 + 250, w0 + 450, w0 + 700];
    return [SHOW[e.lvl - 1], GO[e.lvl - 1], w0 - 100, w0 - 40, w0, w0 + 17, w0 + 50, w0 + 130, w0 + 280];
  }), UI0 - 40, ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => Math.round(UI0 + k * 2 * FR)), Math.round(END)])].sort((a, b) => a - b);

  function apply(P) {
    const tf = `translate(${P.cx.toFixed(2)}px, ${P.sy.toFixed(2)}px)`;
    stage.style.transform = tf;
    fx.style.transform = `translate(${(P.cx * Z).toFixed(2)}px, ${(P.sy * Z).toFixed(2)}px)`;
    rig.style.visibility = 'visible';
    rig.style.transform = `translateY(${P.ry.toFixed(2)}px) rotate(${P.rot.toFixed(3)}deg)`;
    plates.forEach((p, i) => {
      const q = P.plates[i];
      p.style.opacity = q ? 1 : 0;
      p.style.transform = q && q.x ? `translateX(${q.x.toFixed(2)}px)` : 'none';
    });
    words.forEach((el, k) => { el.style.opacity = P.words[k] ? 1 : 0; el.style.transform = P.wt[k]; });
    hero.classList.toggle('ko', P.ko);
    skipEl.style.opacity = P.top ? 0 : ''; // nothing left to skip once the interface comes in
    [[hd, P.top, -G.hd], [desc, P.low, G.ft], [ft, P.low, G.ft]].forEach(([el, q, d]) => {
      el.style.opacity = q ? 1 : '';
      el.style.transform = q && q.off ? `translateY(${(q.off * d).toFixed(1)}px)` : '';
      el.style.webkitMaskImage = el.style.maskImage = q && q.mask !== 'none' ? q.mask : '';
      el.style.webkitMaskSize = el.style.maskSize = q ? '64px' : '';
    });
    draw(P.s, P.fade);
  }
  function rest() {
    html.classList.remove('intro');
    hero.classList.remove('ko');
    [stage, rig, ...plates, ...words, hd, desc, ft, skipEl].forEach(el => { el.style.transform = ''; el.style.opacity = ''; });
    [hd, desc, ft].forEach(el => { el.style.webkitMaskImage = el.style.maskImage = el.style.webkitMaskSize = el.style.maskSize = ''; });
    rig.style.visibility = '';
    fx.style.display = 'none';
  }

  let over = false, raf = 0, t0 = null, stale = false;
  function tick(now) {
    if (over) return;
    if (t0 === null) t0 = now;
    const w = (now - t0) / SLOW;
    if (w >= END) return finish();
    if (stale) { stale = false; measure(); }
    apply(pose(w));
    raf = requestAnimationFrame(tick);
  }
  // a tap, key, wheel or swipe skips the loading, not the arrival: the clock jumps to the interface coming in
  function skip() {
    if (over || SCRUB) return;
    const now = performance.now();
    if (t0 === null || (now - t0) / SLOW < UI0) t0 = now - UI0 * SLOW;
  }
  function finish() {
    if (over || SCRUB) return;
    over = true;
    cancelAnimationFrame(raf);
    rest();
    fx.remove();
    setTimeout(() => { introOn = false; }, 150);
  }

  measure();
  document.fonts.ready.then(() => { stale = true; });
  apply(pose(0)); // the first frame goes up before anything is painted
  if (SCRUB) {
    // review aid: the frame at ?t=, and a handle for scripts/intro-frames.mjs to step through the rest
    window.__intro = { end: Math.round(END), marks, seek(ms) {
      if (ms >= END) { rest(); return; }
      html.classList.add('intro'); fx.style.display = ''; measure(); apply(pose(ms));
    } };
    window.__intro.seek(+arg('t'));
  } else raf = requestAnimationFrame(tick);
  ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(e => addEventListener(e, skip, { once: true, passive: true }));
})();

/* ── cards ───────────────────────────────────────────── */
const stage = $('#stage'), cards = $$('.cd', stage), hd = $('#hd'), seg = $('#seg'), fl = $('#fl'), fr = $('#fr');
const hdLogo = $('#hdLogo'), hdWord = hdLogo.firstElementChild, l1 = $('#l1');
const fin = $('#fin'), under = $('#under');
seg.innerHTML = '<i></i>'.repeat(cards.length);
let cur = 0, busy = null, open = false;

const CH = { down: 'M4.5 8.5l7.5 7.5 7.5-7.5', up: 'M4.5 15.5l7.5-7.5 7.5 7.5' };
const ch = d => `<svg class="ch" viewBox="0 0 24 24" aria-hidden="true"><path d="${CH[d]}"/></svg>`;
const fb = $('#fb');
const layout = i => (i === 0 ? 'hero' : i === cards.length - 1 ? 'last' : 'mid');
const nextName = i => NEXT[lang][i === 0 ? 'hero' : cards[i].dataset.tNext];
function paintChrome(i) {
  $$('i', seg).forEach((s, k) => (s.className = k < i ? 'on' : k === i ? 'now' : ''));
}
function paintFoot(i) {
  const lay = layout(i);
  fb.classList.toggle('hero', lay === 'hero');
  fb.classList.toggle('last', lay === 'last');
  // left: the launch on the hero, the way back after it
  fl.classList.toggle('red', lay === 'hero');
  if (lay === 'hero') { fl.href = APP; fl.removeAttribute('role'); fl.removeAttribute('aria-label'); fl.innerHTML = `<span>${L('НАЧАТЬ', 'START')}</span>`; }
  else { fl.href = '#'; fl.setAttribute('role', 'button'); fl.setAttribute('aria-label', L('Назад', 'Back')); fl.innerHTML = ch('up'); }
  // right: what's inside on the hero, the next card in the middle, the underlay on the last one
  fr.classList.toggle('red', lay === 'mid');
  fr.classList.toggle('split', lay === 'mid');
  fr.classList.toggle('off', lay === 'last' && open);
  if (lay === 'last') { fr.setAttribute('aria-label', L('Ниже', 'Below')); fr.innerHTML = ch('down'); }
  else { fr.removeAttribute('aria-label'); fr.innerHTML = `<span>${lay === 'hero' ? nextName(0) : L('ДАЛЕЕ: ', 'NEXT: ') + nextName(i)}</span>${ch('down')}`; }
}
paintFoot(0);
paintChrome(0);

// a heavy lift, the way a grinder comes out of the hole: a short drive off the stack, the sticking point
// where it almost stops, then the lockout pulls it away accelerating. Same length as the fall, give or take.
const HEAVE = 250;
// the same lift into place: from below to rest, slow off the floor, almost stalling, then locked out dead
// down = true runs it the other way: in from above, landing downward
const heaveIn = (from = '100%', down = false) => { const g = down ? '+' : '-'; return [
  { transform: `translateY(${from})`, easing: 'cubic-bezier(.3,.5,.4,1)' },
  { transform: `translateY(calc(${from} ${g} 12px))`, offset: .26, easing: 'linear' },
  { transform: `translateY(calc(${from} ${g} 16px))`, offset: .5, easing: 'cubic-bezier(.6,0,1,.5)' },
  { transform: 'none' }]; };
const heave = to => [
  { transform: 'none', easing: 'cubic-bezier(.3,.5,.4,1)' },
  { transform: 'translateY(-12px)', offset: .26, easing: 'linear' },
  { transform: 'translateY(-16px)', offset: .5, easing: 'cubic-bezier(.6,0,1,.5)' },
  { transform: to }];

// any input during a transition lands it at once; nothing queues
function settle() {
  if (!busy) return;
  const b = busy; busy = null;
  b.timers.forEach(clearTimeout);
  b.anims.forEach(a => a.cancel());
  b.done();
}

function go(n) {
  if (introOn) return;
  n = Math.max(0, Math.min(cards.length - 1, n));
  if (n === cur) return;
  settle();
  if (open) setUnder(false, true);
  const prev = cur, from = cards[prev], to = cards[n];
  cur = n;
  const b = (busy = { anims: [], timers: [], done: () => {} });
  const A = (el, kf, o) => { const a = el.animate(kf, o); b.anims.push(a); return a; };
  const T = (ms, fn) => b.timers.push(setTimeout(fn, ms));

  const back = n < prev;
  cards.forEach(c => c.classList.remove('top'));
  to.classList.add('on');
  to.classList.add('top');
  // the header rides the slab: on the way in from the hero it is the slab's top edge, falling with it;
  // on the way back to the hero it is heaved off with it and the hero's own strip comes back once it's out
  const hdIn = prev === 0, hdOut = n === 0;
  // back to the hero the header cuts to the hero's strip at once: the falling hero covers that edge first
  if (!hdOut) hd.classList.add('full'); else hd.classList.remove('full');
  paintChrome(n);
  // the footer re-splits and re-inks in the same four hard steps when its layout changes
  const cols = lay => { const w = fb.clientWidth - 12; return lay === 'mid' ? `96px ${w - 96}px` : `${w / 2}px ${w / 2}px`; };
  const morph = layout(prev) !== layout(n) && !reduce;
  if (morph) {
    const step = { duration: 220, easing: 'steps(4, jump-end)', fill: 'forwards' };
    A(fb, [{ gridTemplateColumns: cols(layout(prev)) }, { gridTemplateColumns: cols(layout(n)) }], step);
    const RED = { backgroundColor: getComputedStyle(html).getPropertyValue('--accent').trim(), color: '#0b0a09', boxShadow: 'inset 0 0 0 2px rgba(233,225,205,0)' };
    const DARK = { backgroundColor: '#0b0a09', color: '#e9e1cd', boxShadow: 'inset 0 0 0 2px rgba(233,225,205,.3)' };
    [[fl, layout(n) === 'hero'], [fr, layout(n) === 'mid']].forEach(([el, red]) => {
      if (el.classList.contains('red') !== red) A(el, [red ? DARK : RED, red ? RED : DARK], step);
    });
  } else paintFoot(n);
  enter(to);
  b.done = () => { paintFoot(n); from.classList.remove('on'); hd.classList.toggle('full', n > 0); };

  if (reduce) return settle();

  // a stack of slabs, worked the way the thumb pushes, one move both ways. Forward: the next slab is
  // lifted in from below (the heave) and locks out dead at the top, the screen jolts up. Back: the same
  // move mirrored, the previous slab comes down from above and lands dead, the screen jolts down.
  const slab = to, H = stage.clientHeight, dur = HEAVE;
  const o = { duration: dur, easing: 'linear', fill: 'forwards' };
  slab.classList.add('falling');
  slab.classList.toggle('down', back);
  A(slab, back ? heaveIn('-100%', true) : heaveIn(), o);
  if (hdIn) A(hd, heaveIn(`${H}px`), o);
  const done = b.done;
  b.done = () => { slab.classList.remove('falling', 'down'); done(); };
  T(dur, () => {
    if (morph) paintFoot(n);
    from.classList.remove('on');
    to.classList.remove('falling', 'down');
    jolt(b, !back);
    T(120, settle);
  });
}
function jolt(b, up) {
  const k = up ? -1 : 1;
  const a = $('#app').animate([{ transform: `translateY(${7 * k}px)`, easing: 'steps(1, end)' }, { transform: `translateY(${-2 * k}px)`, easing: 'steps(1, end)' }, { transform: 'none' }], { duration: 120 });
  if (b) b.anims.push(a);
}

/* ── the underlay: the last card lifts and shows what's under it ── */
// the card's own bottom padding sits behind the footer, so it lifts by the underlay plus the footer
function lift() { return $('.uin').offsetHeight + $('#ft').offsetHeight; }
let liftAnim = null;
function setUnder(on, instant) {
  if (on === open) return;
  open = on;
  liftAnim?.cancel();
  const up = `translateY(${-lift()}px)`;
  if (on) under.classList.add('on');
  if (instant || reduce) {
    fin.style.transform = on ? up : '';
    if (!on) under.classList.remove('on');
  } else {
    // up is a heave off the underlay, down is the fall back onto it
    liftAnim = on ? fin.animate(heave(up), { duration: HEAVE, easing: 'linear', fill: 'forwards' })
      : fin.animate([{ transform: up }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.11,0,.5,0)', fill: 'forwards' });
    liftAnim.onfinish = () => {
      fin.style.transform = on ? up : ''; liftAnim.cancel(); liftAnim = null;
      if (!on) under.classList.remove('on');
      jolt();
    };
  }
  under.setAttribute('aria-hidden', String(!on));
  paintFoot(cur);
}
// JETTSBA runs the full column, like LIGHTWEIGHT on the hero
function fitSign() {
  const b = $('#sign b'), desk = matchMedia('(min-width: 1024px) and (min-height: 560px)').matches;
  b.style.setProperty('--sw', '100px');
  // on a desk it runs exactly as wide as the footer's buttons below it
  const room = desk ? $('#fb').offsetWidth : $('#sign').clientWidth;
  const fs = (100 * room) / b.offsetWidth;
  b.style.setProperty('--sw', fs + 'px');
}
fitSign(); document.fonts.ready.then(fitSign);
addEventListener('resize', () => { fitSign(); fit(); if (open) fin.style.transform = `translateY(${-lift()}px)`; });

const last = () => cur === cards.length - 1;
const next = () => (last() ? setUnder(true) : go(cur + 1));
const prev = () => (open ? setUnder(false) : go(cur - 1));
fl.onclick = e => { if (cur > 0) { e.preventDefault(); prev(); } };
fr.onclick = e => { e.preventDefault(); next(); };
hdLogo.onclick = () => { if (cur > 0) go(0); };

// wheel: one gesture, one card. After a card moves, nothing moves for 450 ms whatever comes in:
// a trackpad's first events are jumpy, and that jitter read as a second swipe. Past that, a
// gesture ends on a 200 ms gap in the stream, or when a dying inertia swells again hard
// (Safari keeps momentum going for a second or more, so a new swipe often arrives on top of it).
let wAcc = 0, wLock = false, wT = 0, wAt = 0, wLow = 0, wPeak = 0, wFell = false;
$('#app').addEventListener('wheel', e => {
  e.preventDefault();
  const t = performance.now(), d = Math.abs(e.deltaY);
  if (wLock && t - wAt > 450) {
    wPeak = Math.max(wPeak, d);
    if (d < wPeak / 3) { if (!wFell) wLow = d; wFell = true; }
    if (wFell) wLow = Math.min(wLow, d);
    // a new swipe climbs well clear of the tail's lowest point; jitter in the tail never does
    if (t - wT > 200 || (wFell && d > wLow + 25)) { wLock = false; wAcc = 0; }
  } else if (!wLock && t - wT > 200) wAcc = 0;
  wT = t;
  if (wLock || introOn) return;
  wAcc += e.deltaY;
  if (Math.abs(wAcc) > 30) { wLock = true; wAt = t; wPeak = d; wFell = false; wAcc > 0 ? next() : prev(); }
}, { passive: false });
// touch: one decisive vertical swipe, one card
let ty = null, tx = 0;
$('#app').addEventListener('touchstart', e => { ty = e.touches[0].clientY; tx = e.touches[0].clientX; }, { passive: true });
$('#app').addEventListener('touchend', e => {
  if (ty === null) return;
  const dy = ty - e.changedTouches[0].clientY, dx = tx - e.changedTouches[0].clientX; ty = null;
  if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) dy > 0 ? next() : prev();
}, { passive: true });
addEventListener('keydown', e => {
  if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); next(); }
  if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); prev(); }
});

/* ── card widgets ────────────────────────────────────── */
function enter(c) {
  if (c.dataset.enter !== 'code' || reduce) return;
  const F = '4829137';
  $$('#code b').forEach((t, i) => { let n = 0; const iv = setInterval(() => { t.textContent = (Math.random() * 10) | 0; if (++n > 5 + i * 2) { clearInterval(iv); t.textContent = F[i]; } }, 50); });
}

// 02: the plan, a day per tap; the name in bold, its weight after the house square, the range on the right
(function plan() {
  const D = {
    A: [['BENCH PRESS', 100, '3 × 6–8'], ['INCLINE DB PRESS', 34, '3 × 8–10'], ['WEIGHTED DIP', '+20', '3 × 8–10'], ['CABLE FLY', 15, '3 × 12–15'], ['SKULL CRUSHER', 35, '3 × 10–12'], ['PUSHDOWN', 30, '3 × 12–15']],
    B: [['DEADLIFT', 180, '3 × 5–6'], ['WEIGHTED PULL-UP', '+15', '3 × 6–8'], ['BARBELL ROW', 90, '3 × 8–10'], ['LAT PULLDOWN', 70, '3 × 10–12'], ['BARBELL CURL', 40, '3 × 8–10'], ['HAMMER CURL', 18, '3 × 10–12']],
    C: [['SQUAT', 140, '3 × 5–6'], ['OVERHEAD PRESS', 60, '3 × 6–8'], ['ROMANIAN DEADLIFT', 120, '3 × 8–10'], ['LEG PRESS', 220, '3 × 10–12'], ['LATERAL RAISE', 12, '3 × 12–15'], ['STANDING CALF RAISE', 80, '3 × 12–15']],
  };
  const days = $('#days'), dl = $('#dlist');
  let day = 'A';
  const show = d => {
    day = d;
    $$('.day', days).forEach(b => b.classList.toggle('sel', b.dataset.d === d));
    dl.innerHTML = D[d].map(([n, w, s], i) => `<li><span class="ex"><i class="num">${String(i + 1).padStart(2, '0')}</i><b class="num">${n}</b><span class="sq"></span><em class="num">${w} ${L('КГ', 'KG')}</em></span><span class="rg">${s}</span></li>`).join('');
  };
  days.onclick = e => { const b = e.target.closest('.day'); if (b) show(b.dataset.d); };
  show('A');
})();

// 03: the card answers the way the app does (double progression, the feel only backs a top-out)
(function demo() {
  const card = $('#demoCard'), reps = $$('.rep', card), adv = $('#adv'), feel = $('#feel');
  let f = '', led = true;
  const paint = () => {
    const r = reps.map(b => +b.dataset.r);
    reps.forEach((b, i) => { b.textContent = r[i]; b.classList.toggle('top', r[i] === 10); b.classList.toggle('lo', r[i] < 8); });
    $$('button', feel).forEach(b => b.classList.toggle('sel', b.dataset.f === f));
    // the hint leads the hand: the middle set, then the bottom one until all three are topped, then ЛЕГКО; once that's picked it's gone
    const all = r.every(x => x === 10);
    if (all && f === 'lt') led = false;
    const want = !led ? null : [1, 2, 0].map(i => reps[i]).find(b => +b.dataset.r !== 10) || (all ? $('.lt', feel) : null);
    reps.concat($$('button', feel)).forEach(b => b.classList.toggle('ping', b === want));
    let cls = '', head, why;
    if (r[0] < 8) { cls = 'dn'; head = `${L('СБАВЬ ДО', 'DROP TO')} 57.5`; why = L('ПЕРВЫЙ ПОДХОД НЕ ДОТЯНУЛ', 'FIRST SET FELL SHORT'); }
    else if (r.every(x => x === 10)) { cls = 'up'; head = `${L('ПРИБАВЛЯЙ', 'GO UP')} → 62.5`; why = f === 'lt' ? L('ДОБИЛ + ЛЕГКО', 'TOPPED + LIGHT') : L('ВСЕ ПОДХОДЫ ДОБИТЫ', 'ALL SETS TOPPED'); }
    else { head = L('ДЕРЖИ 60', 'HOLD 60'); why = L('ДОБИРАЙ ПОВТОРЫ ДО ВЕРХА', 'CHASE THE REPS TO THE TOP'); }
    adv.className = 'adv ' + cls;
    const ic = cls ? '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 13l6-6 6 6M6 19l6-6 6 6"/></svg>' : '';
    adv.innerHTML = `${ic}<b>${head}</b><span>${why}</span>`;
  };
  reps.forEach(b => (b.onclick = () => { const r = +b.dataset.r; b.dataset.r = r >= 10 ? 6 : r + 1; paint(); }));
  feel.onclick = e => { const b = e.target.closest('button'); if (!b) return; f = f === b.dataset.f ? '' : b.dataset.f; paint(); };
  paint();
})();

// 04: the journal's chart: top set, estimated 1RM (Epley), volume per session
(function journal() {
  const S = [[60, 10], [60, 10], [62.5, 8], [62.5, 9], [62.5, 10], [65, 8], [65, 9], [65, 10], [67.5, 8], [67.5, 8], [67.5, 9], [67.5, 10], [70, 8], [70, 9]];
  const top = S.map(s => s[0]), rm = S.map(([w, r]) => w * (1 + r / 30)), vol = S.map(([w, r]) => w * (r * 3 - 2));
  // drawn in the box's own pixels (one viewBox unit = one px), so the labels and strokes keep
  // the type scale of the other cards however wide the column gets; the 320:150 shape stays
  const svg = $('#chart'), pl = 34, pt = 8, pb = 22;
  let W = 320, H = 150;
  const xs = i => pl + (i * (W - pl - 6)) / (S.length - 1);
  function draw(k) {
    W = Math.round(svg.clientWidth) || 320; H = Math.round(W * 150 / 320);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const v = k === 'top' ? top : k === 'rm' ? rm : vol;
    const lo = Math.floor(Math.min(...v) * .96 / 5) * 5, hi = Math.ceil(Math.max(...v) * 1.02 / 5) * 5;
    const ys = x => pt + (H - pt - pb) * (1 - (x - lo) / (hi - lo));
    let g = '';
    [lo, (lo + hi) / 2, hi].forEach(t => { g += `<line class="gl" x1="${pl}" x2="${W}" y1="${ys(t)}" y2="${ys(t)}"/><text x="0" y="${ys(t) + 3.5}">${Math.round(t)}</text>`; });
    g += `<text x="${pl}" y="${H - 4}">${L('НЕД', 'WK')} 01</text><text x="${W}" y="${H - 4}" text-anchor="end">${L('НЕД', 'WK')} 14</text>`;
    if (k === 'vol') {
      const st = (W - pl - 4) / S.length, bw = st - 4;
      v.forEach((x, i) => { g += `<rect class="bar${i === v.length - 1 ? ' last' : ''}" x="${pl + 4 + i * st}" y="${ys(x)}" width="${bw}" height="${H - pb - ys(x)}"/>`; });
    } else {
      // the top set is a staircase: it holds until the range is topped, then steps
      const step = k === 'top';
      let d = `M${xs(0)},${ys(v[0])}`;
      v.forEach((x, i) => { if (i) d += step ? `H${xs(i)}V${ys(x)}` : `L${xs(i)},${ys(x)}`; });
      g += `<path class="ln${step ? '' : ' acc'}" d="${d}"/>`;
      v.forEach((x, i) => { if (!step || i === 0 || x !== v[i - 1]) g += `<rect class="pt${step ? '' : ' acc'}" x="${xs(i) - 3.5}" y="${ys(x) - 3.5}" width="7" height="7"/>`; });
    }
    svg.innerHTML = g;
  }
  let k = 'top';
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; k = b.dataset.k; $$('#tabs button').forEach(x => x.classList.toggle('sel', x === b)); draw(k); };
  draw(k);
  new ResizeObserver(() => { if (Math.round(svg.clientWidth) !== W) draw(k); }).observe(svg);
})();

// 05: the app's figure (shared/figure.ts), drawn at Ronnie Coleman's girths in his prime
(function body() {
  const PATH = "M190.0 14 L202.0 16 L208.0 25 L209.0 39 L206.0 51 L200.0 60 L200.3 68 L206.1 76 L226.8 82 L247.5 88 L264.8 100 L272.8 115 L277.4 134 L278.6 152 L272.8 170 L269.4 186 L271.6 204 L267.1 220 L257.9 232 L250.9 228 L252.1 208 L248.6 188 L244.1 166 L241.8 146 L238.3 138 L234.8 152 L226.6 176 L221.8 196 L226.5 214 L235.8 232 L239.3 250 L246.5 268 L243.8 292 L236.7 314 L229.8 332 L227.4 346 L233.0 362 L229.3 386 L218.0 408 L220.0 420 L226.0 426 L224.0 434 L202.0 434 L202.0 420 L205.0 396 L203.0 368 L201.0 340 L201.0 312 L199.0 286 L195.0 262 L190.0 256 L185.0 262 L181.0 286 L179.0 312 L179.0 340 L177.0 368 L175.0 396 L178.0 420 L178.0 434 L156.0 434 L154.0 426 L160.0 420 L162.0 408 L150.7 386 L147.0 362 L152.6 346 L150.3 332 L143.3 314 L136.2 292 L133.5 268 L140.7 250 L144.2 232 L153.5 214 L158.2 196 L153.4 176 L145.2 152 L141.7 138 L138.3 146 L135.9 166 L131.4 188 L127.9 208 L129.1 228 L122.2 232 L113.0 220 L108.3 204 L110.7 186 L107.2 170 L101.5 152 L102.6 134 L107.2 115 L115.3 100 L132.5 88 L153.2 82 L173.9 76 L179.7 68 L180.0 60 L174.0 51 L171.0 39 L172.0 25 L178.0 16 Z";
  const PTS = [{"field": "neck", "x": 190, "y": 70, "side": "l"}, {"field": "shoulders", "x": 256.7, "y": 96, "side": "r"}, {"field": "chest", "x": 190, "y": 128, "side": "l"}, {"field": "arm", "x": 275.1, "y": 150, "side": "r"}, {"field": "waist", "x": 190, "y": 194, "side": "l"}, {"field": "hips", "x": 190, "y": 232, "side": "r"}, {"field": "thigh", "x": 156.8, "y": 282, "side": "l"}, {"field": "calf", "x": 229.4, "y": 372, "side": "r"}];
  const V = { neck: 51, shoulders: 165, chest: 147, arm: 61, waist: 91, hips: 110, thigh: 91, calf: 56 };
  const N = { ru: { neck: 'ШЕЯ', shoulders: 'ПЛЕЧИ', chest: 'ГРУДЬ', arm: 'БИЦЕПС', waist: 'ТАЛИЯ', hips: 'БЕДРА', thigh: 'БЕДРО', calf: 'ИКРА' },
              en: { neck: 'NECK', shoulders: 'SHOULDERS', chest: 'CHEST', arm: 'ARM', waist: 'WAIST', hips: 'HIPS', thigh: 'THIGH', calf: 'CALF' } };
  const BW = 112, BH = 54, GAP = 6;
  // each box at its dot's height, pushed down just enough to clear the one above it (as in the app)
  const rows = new Map();
  for (const side of ['l', 'r']) {
    let floor = -Infinity;
    for (const p of PTS.filter(q => q.side === side).sort((a, b) => a.y - b.y)) { const y = Math.max(p.y, floor); rows.set(p.field, y); floor = y + BH + GAP; }
  }
  // the frame: as wide as the box allows at the figure's height, capped so the boxes stay near it on a wide screen
  const fig = $('#fig');
  let fx = 0, fw = 380;
  function frame() {
    const w = fig.clientWidth, h = fig.clientHeight;
    fw = w && h ? Math.max(380, Math.min(540, (446 * w) / h)) : 380;
    fx = (380 - fw) / 2;
    fig.setAttribute('viewBox', `${fx} 0 ${fw} 446`);
  }
  function paint() {
    frame();
    let g = `<defs><pattern id="gt" width="48" height="48" patternUnits="userSpaceOnUse"><image href="/img/grain-w-50.png" width="48" height="48"/></pattern>`
      + `<mask id="gm" maskUnits="userSpaceOnUse" x="0" y="0" width="380" height="460"><rect width="380" height="460" fill="url(#gt)"/></mask></defs>`
      + `<path d="${PATH}" class="bd" mask="url(#gm)" opacity=".5"/><path d="${PATH}" fill="none" stroke="var(--fg)" stroke-width="1.5"/>`;
    for (const p of PTS) {
      const by = rows.get(p.field), tx = p.side === 'r' ? fx + fw - BW - 2 : fx + 2;
      g += `<g class="pt"><line class="guide" x1="${p.x}" y1="${p.y}" x2="${p.side === 'r' ? tx : tx + BW}" y2="${by}"/><circle cx="${p.x}" cy="${p.y}" r="5"/>`
        + `<rect x="${tx}" y="${by - BH / 2}" width="${BW}" height="${BH}"/><text x="${tx + 11}" y="${by - 8}">${N[lang][p.field]}</text>`
        + `<text class="v" x="${tx + 11}" y="${by + 18}">${V[p.field]}<tspan class="u"> ${L('СМ', 'CM')}</tspan></text></g>`;
    }
    fig.innerHTML = g;
    $('#bwv').innerHTML = `130<small>${L('КГ', 'KG')}</small>`;
  }
  addEventListener('resize', paint);
  paint();
})();

// 07: the button slides one red plate onto the bare sleeve, the screen takes the hit, then the app
(function loadPlate() {
  const sleeve = $('#sleeve0');
  $('#goB').onclick = e => {
    if (reduce || sleeve.firstChild) return;
    e.preventDefault();
    const p = document.createElement('span');
    p.className = 'plate hot'; p.style.setProperty('--t', PLATE[20].t); p.style.setProperty('--d', PLATE[20].d); p.innerHTML = '<i>20</i>';
    sleeve.appendChild(p);
    // a plate goes on from the sleeve's open end: slid in from the right, stopped dead on the collar
    p.animate([{ transform: 'translateX(100vw)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.11,0,.5,0)' });
    setTimeout(jolt, 260);
    setTimeout(() => { location.href = APP; }, 640);
  };
})();

// review aid: ?cta skips the intro and opens on the last card
(function () {
  if (!/[?&]cta/.test(location.search)) return;
  const n = cards.length - 1;
  cards.forEach((c, i) => c.classList.toggle('on', i === n));
  cur = n; hd.classList.add('full'); paintChrome(n); paintFoot(n);
})();


/* ── the visit count: one view of the page, one tap through to the app (server/main.ts recordHit).
   Nothing is stored on the device; the server counts a visitor by a hash it forgets the next day. ── */
(function () {
  const hit = kind => {
    const q = new URLSearchParams(location.search);
    const body = JSON.stringify({ kind, path: location.pathname, lang: html.lang, ref: document.referrer, source: q.get('utm_source') || q.get('ref') });
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/hit', body))) fetch('/api/hit', { method: 'POST', body, keepalive: true }).catch(() => {});
  };
  hit('view');
  addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (a && a.href.startsWith(APP.split('?')[0])) hit('open'); }, true);
})();
