/**
 * A home-screen app on iOS is told at launch that its viewport is shorter than the screen — by
 * about the status bar — and keeps believing it until something (the keyboard, a rotation)
 * makes WebKit measure again. Layouts sized to the viewport sat ~60pt short, and the first
 * keyboard then corrected them mid-tap: the page jumped between pointerdown and click, and a
 * tap aimed at a measurement landed on whatever had been above it.
 *
 * In standalone mode the app owns the whole screen, so the screen is the right number and it is
 * never wrong. Browsers keep the CSS fallback (`100dvh`, `inset: 0`), which they get right.
 */
export function pinAppHeight() {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!standalone) return;
  const portrait = matchMedia('(orientation: portrait)');
  const set = () => {
    // iOS reports `screen` in portrait terms whatever the orientation.
    const h = portrait.matches ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    document.documentElement.style.setProperty('--app-h', `${h}px`);
  };
  set();
  portrait.addEventListener('change', set);
}
