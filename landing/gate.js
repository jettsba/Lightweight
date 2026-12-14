// Before the first paint: whether the bar gets loaded in front of the visitor (landing.js) or the page
// simply stands loaded: once a session, never under reduced motion, `?replay`
// to see it again. A file, not inline: the CSP allows only this.
(function () {
  var h = document.documentElement, q = location.search;
  try {
    var home = location.pathname === '/' || location.pathname === '/en/';
    var again = /[?&]replay/.test(q);
    var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (home && !calm && !/[?&]cta/.test(q) && (again || !sessionStorage.getItem('lw.intro'))) {
      h.classList.add('intro');
      sessionStorage.setItem('lw.intro', '1');
    }
  } catch (e) {}
})();

// Safari on the Mac draws a light rim round a dark-edged tab icon; there it gets a solid bright kettlebell.
// iPadOS also says Macintosh, but has touch. Chrome, Edge and Firefox carry no "Version/".
(function () {
  var ua = navigator.userAgent;
  if (!/Macintosh/.test(ua) || !/Version\/[\d.]+.*Safari/.test(ua) || navigator.maxTouchPoints > 0) return;
  var links = document.querySelectorAll('link[rel="icon"]');
  for (var i = 0; i < links.length; i++) links[i].setAttribute('href', links[i].getAttribute('href').replace('/favicon-', '/favicon-mac-') + '?v=2');
})();
