// A language picked here is remembered, so `/` stops guessing (server/hosts.ts reads lw_lang).
// A preference, not tracking: no id, one word, a year.
for (const a of document.querySelectorAll('[data-lang]')) {
  a.addEventListener('click', () => {
    document.cookie = `lw_lang=${a.dataset.lang}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
  });
}
