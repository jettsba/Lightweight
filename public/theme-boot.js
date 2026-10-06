// The theme and accent before the first paint, so a light theme never flashes dark: the chosen
// theme, else the device's. The colours are in the stylesheet (src/lib/themes.ts keeps the choice).
// A file, not inline: the Content-Security-Policy allows scripts from this origin only.
try {
  var m = localStorage.getItem('lw.theme');
  var t = m === 'light' || m === 'dark' ? m : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  var h = document.documentElement;
  h.dataset.theme = t;
  h.dataset.accent = localStorage.getItem('lw.accent.' + t) || 'blood';
  if (t === 'light') {
    document.querySelector('meta[name="theme-color"]').setAttribute('content', '#ece5d4');
    document.querySelector('meta[name="color-scheme"]').setAttribute('content', 'light');
  }
} catch (e) {}
