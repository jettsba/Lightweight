// A language picked here is remembered, so `/` stops guessing (server/hosts.ts reads lw_lang).
// A preference, not tracking: no id, one word, a year.
for (const a of document.querySelectorAll('[data-lang]')) {
  a.addEventListener('click', () => {
    document.cookie = `lw_lang=${a.dataset.lang}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
  });
}

// The visitor count (server/main.ts recordHit): one view of this page, one tap on "open the app".
// Nothing is stored on the device; the server counts a visitor by a hash it forgets the next day.
const hit = (kind) => {
  const body = JSON.stringify({
    kind,
    path: location.pathname,
    lang: document.documentElement.lang,
    ref: document.referrer,
    source: new URLSearchParams(location.search).get('utm_source') || new URLSearchParams(location.search).get('ref'),
  });
  if (!navigator.sendBeacon?.('/api/hit', body)) fetch('/api/hit', { method: 'POST', body, keepalive: true }).catch(() => {});
};
if (!document.querySelector('main.lost')) hit('view');
for (const a of document.querySelectorAll('.go')) a.addEventListener('click', () => hit('open'));

// Safari on the Mac draws a light rim round a dark-edged tab icon and a white plate under a dim one;
// there it gets a solid red kettlebell. iPadOS also says Macintosh, but has touch. Chrome, Edge and
// Firefox carry no "Version/". Deferred, it still runs before the page loads, when Safari asks for the icon.
{
  const ua = navigator.userAgent;
  if (/Macintosh/.test(ua) && /Version\/[\d.]+.*Safari/.test(ua) && !(navigator.maxTouchPoints > 0)) {
    for (const l of document.querySelectorAll('link[rel="icon"]')) {
      l.setAttribute('href', l.getAttribute('href').replace('/favicon-', '/favicon-mac-') + '?v=2');
    }
  }
}
