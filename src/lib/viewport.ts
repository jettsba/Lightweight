/**
 * A home-screen app on iOS is told at launch that its viewport is shorter than the screen — by
 * about the status bar — and keeps believing it until something (the keyboard, a rotation)
 * makes WebKit measure again. Worse, after the keyboard goes away it can come back short again.
 * Layouts sized to the viewport sat ~60pt short: Start floated above the bottom, and the
 * workout's action bar was cut off once a field had been typed in.
 *
 * In standalone mode the app owns the whole screen, so the screen is the right number and it is
 * never wrong. Browsers keep the CSS fallback (`100dvh`, `inset: 0`), which they get right.
 */
function isStandalone(): boolean {
  // `navigator.standalone` is the old WebKit flag; newer iOS web apps can leave it unset and
  // report the manifest's display mode instead. Either one means: no browser chrome, full screen.
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches
  );
}

export function pinAppHeight() {
  if (!isStandalone()) return;
  const portrait = matchMedia('(orientation: portrait)');
  const set = () => {
    // iOS reports `screen` in portrait terms whatever the orientation.
    const h = portrait.matches ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    document.documentElement.style.setProperty('--app-h', `${h}px`);
  };
  set();
  portrait.addEventListener('change', set);

  // The keyboard scrolls the page to show the field and iOS does not always scroll it back. A
  // screen laid out to the screen has nothing to scroll, so once no field holds focus, put it back.
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      const el = document.activeElement;
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
      if (!typing && document.querySelector('.app.fixed-height') && window.scrollY !== 0) window.scrollTo(0, 0);
    }, 60);
  });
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
    ].join('\n');
  };
  write();
  for (const e of ['resize', 'scroll', 'focusin', 'focusout', 'orientationchange']) window.addEventListener(e, () => setTimeout(write, 50), true);
  window.visualViewport?.addEventListener('resize', write);
  window.visualViewport?.addEventListener('scroll', write);
  setInterval(write, 1000);
}
