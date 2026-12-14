// The theme and accent before the first paint, so a light theme never flashes dark: the chosen
// theme, else dark, or the device's for a device signed in before dark was the default (the same
// rule as src/lib/themes.ts, which keeps the choice). The colours are in the stylesheet.
// A file, not inline: the Content-Security-Policy allows scripts from this origin only.
try {
  var m = localStorage.getItem('lw.theme');
  if (m !== 'light' && m !== 'dark' && m !== 'auto') {
    m = 'dark';
    for (var i = 0; i < localStorage.length; i++) if (localStorage.key(i).indexOf('lw.boot.') === 0) m = 'auto';
  }
  var t = m === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : m;
  var h = document.documentElement;
  h.dataset.theme = t;
  h.dataset.accent = localStorage.getItem('lw.accent.' + t) || 'blood';
  if (t === 'light') {
    document.querySelector('meta[name="theme-color"]').setAttribute('content', '#ece5d4');
    document.querySelector('meta[name="color-scheme"]').setAttribute('content', 'light');
  }
} catch (e) {}

// Safari on the Mac draws a light rim round a dark-edged tab icon; there it gets a solid bright kettlebell (a dim one gets a white plate).
// iPadOS also says Macintosh, but has touch. Chrome, Edge and Firefox carry no "Version/".
(function () {
  var ua = navigator.userAgent;
  if (!/Macintosh/.test(ua) || !/Version\/[\d.]+.*Safari/.test(ua) || navigator.maxTouchPoints > 0) return;
  var links = document.querySelectorAll('link[rel="icon"]');
  for (var i = 0; i < links.length; i++) links[i].setAttribute('href', links[i].getAttribute('href').replace('/favicon-', '/favicon-mac-') + '?v=2');
})();
