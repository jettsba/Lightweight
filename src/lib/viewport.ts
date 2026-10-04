/**
 * How tall the app is, in a home-screen app on iOS. What a phone reported (the readout below,
 * iPhone 402×874): the screen is 874, but "100%" of the page is 812 — the screen less the 62 pt
 * status bar — and iOS paints only as far down as the layout viewport reaches. That viewport is
 * as tall as the document, up to the screen: a page 812 tall gets 812 painted and a black band
 * under it, a page 874 tall gets the whole screen. So:
 *
 * - the document is never shorter than the screen, in pixels (`--screen-h` on body), not in
 *   percent or `dvh`, which follow the short viewport down and keep it short — that is how the
 *   keyboard left the workout's action bar cut off;
 * - the app is as tall as what is actually painted (`innerHeight`), re-read whenever it changes
 *   except while a field has focus (the keyboard is moving it then and the layout must hold);
 * - `--vh-gap` is how much of the screen is not painted; that part already lies under the home
 *   indicator, so it comes off the bottom safe-area padding instead of being added twice.
 *
 * Browsers keep the CSS fallbacks (`100dvh`, `inset: 0`), which they get right.
 */
/** A home-screen app on iOS, and only there. `navigator.standalone` exists in iOS Safari alone
 *  (false in the browser, true from the home screen; newer iOS may also just report the display
 *  mode). Android web apps are left out on purpose: there `screen.height` includes the system
 *  bars, so sizing the page to it would make it taller than what is visible — and `100dvh`,
 *  the fallback, is already right on Android. */
function isIosHomeScreenApp(): boolean {
  if (!('standalone' in navigator)) return false;
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches
  );
}

const typing = () => {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
};

export function pinAppHeight() {
  if (!isIosHomeScreenApp()) return;
  const root = document.documentElement.style;
  const portrait = matchMedia('(orientation: portrait)');
  const screenH = () => (portrait.matches ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height));
  const set = () => {
    root.setProperty('--screen-h', `${screenH()}px`);
    if (typing()) return;
    const h = window.innerHeight;
    root.setProperty('--app-h', `${h}px`);
    root.setProperty('--vh-gap', `${Math.max(0, screenH() - h)}px`);
    // The keyboard scrolls the page to show the field and iOS does not always scroll it back.
    if (document.querySelector('.app.fixed-height') && window.scrollY !== 0) window.scrollTo(0, 0);
  };
  set();
  window.addEventListener('resize', () => setTimeout(set, 50));
  window.visualViewport?.addEventListener('resize', () => setTimeout(set, 50));
  // After the keyboard goes, iOS settles its sizes a beat later than the blur.
  document.addEventListener('focusout', () => {
    setTimeout(set, 80);
    setTimeout(set, 400);
  });
  portrait.addEventListener('change', () => setTimeout(set, 100));
}

/**
 * A small readout of every height iOS reports, live through the keyboard opening and closing,
 * for diagnosing on a real phone what no desktop browser reproduces. Switched on and off by
 * tapping the version in Settings five times (a home-screen app has no address bar for `?vp`),
 * or in a browser with `?vp` / `?vp=off`. Remembered on the device.
 */
export function toggleViewportProbe() {
  try {
    if (localStorage.getItem('lw.vp') === '1') localStorage.removeItem('lw.vp');
    else localStorage.setItem('lw.vp', '1');
  } catch {
    return;
  }
  location.reload();
}

export function viewportProbe() {
  try {
    const q = new URLSearchParams(location.search).get('vp');
    if (q === 'off') localStorage.removeItem('lw.vp');
    else if (q !== null) localStorage.setItem('lw.vp', '1');
    if (localStorage.getItem('lw.vp') !== '1') return;
  } catch {
    return;
  }
  const el = document.createElement('pre');
  el.style.cssText =
    'position:fixed;left:4px;bottom:calc(env(safe-area-inset-bottom) + 90px);z-index:999;margin:0;padding:6px 8px;' +
    'font:10px/1.3 ui-monospace,monospace;text-transform:none;letter-spacing:0;background:rgba(0,0,0,.85);color:#9f9;pointer-events:none';
  document.body.appendChild(el);
  const nav = navigator as Navigator & { standalone?: boolean };
  const write = () => {
    const vv = window.visualViewport;
    const app = document.querySelector('.app')?.getBoundingClientRect();
    el.textContent = [
      `standalone ${nav.standalone} dm ${matchMedia('(display-mode: standalone)').matches}`,
      `screen ${screen.width}x${screen.height}  --app-h ${getComputedStyle(document.documentElement).getPropertyValue('--app-h') || '-'} gap ${getComputedStyle(document.documentElement).getPropertyValue('--vh-gap') || '-'}`,
      `inner ${innerWidth}x${innerHeight}  outer ${outerHeight}`,
      `vv ${vv ? `${Math.round(vv.height)} top ${Math.round(vv.offsetTop)} scale ${vv.scale.toFixed(2)}` : '-'}`,
      `scrollY ${Math.round(scrollY)}  doc ${document.documentElement.clientHeight}/${document.documentElement.scrollHeight}`,
      `.app ${app ? `${Math.round(app.top)}..${Math.round(app.bottom)}` : '-'}`,
      `.page ${(() => {
        const p = document.querySelector('.page');
        return p ? `${p.scrollTop}/${p.scrollHeight - p.clientHeight}` : '-';
      })()}`,
    ].join('\n');
  };
  write();
  for (const e of ['resize', 'scroll', 'focusin', 'focusout', 'orientationchange']) window.addEventListener(e, () => setTimeout(write, 50), true);
  window.visualViewport?.addEventListener('resize', write);
  window.visualViewport?.addEventListener('scroll', write);
  setInterval(write, 1000);
}
