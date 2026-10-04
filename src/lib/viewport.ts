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
