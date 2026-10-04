/**
 * How tall the app is, in a home-screen app on iOS. Measured on a phone (the readout below):
 * at launch the web view fills the screen (innerHeight 874 on a 874-pt screen), but once the
 * keyboard has been up and gone it can come back 62 pt short (innerHeight 812) and stay short —
 * whatever is drawn below that line is simply not shown. Sizing to the screen therefore cut the
 * workout's action bar off. So the app follows what is actually visible: `innerHeight`, re-read
 * whenever it changes, except while a field has focus, when the keyboard is what is changing it
 * and the layout must hold still under the sheet.
 *
 * Browsers keep the CSS fallback (`100dvh`, `inset: 0`), which they get right.
 */
function isStandalone(): boolean {
  // `navigator.standalone` is the old WebKit flag; newer iOS web apps also report the manifest's
  // display mode. Either one means: no browser chrome, full screen.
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
  if (!isStandalone()) return;
  const set = () => {
    if (typing()) return;
    document.documentElement.style.setProperty('--app-h', `${window.innerHeight}px`);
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
  matchMedia('(orientation: portrait)').addEventListener('change', () => setTimeout(set, 100));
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
      `screen ${screen.width}x${screen.height}  --app-h ${getComputedStyle(document.documentElement).getPropertyValue('--app-h') || '-'}`,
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
