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
