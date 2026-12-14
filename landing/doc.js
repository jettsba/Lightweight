// A title never runs off the screen: the longest word sets the size. The name in the footer runs the
// full column, on a desk as tall as the links beside it. And a language picked here is remembered.
(function () {
  function fit() {
    // a phone's Safari draws the page on under its floating toolbar, past 100lvh, and no CSS unit
    // reaches that strip, so the page's own screen is the device's: the footer starts below it
    if (matchMedia('(pointer: coarse)').matches && screen.height) {
      var land = matchMedia('(orientation: landscape)').matches;
      var sh = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
      document.documentElement.style.setProperty('--zh', Math.max(sh, innerHeight) + 'px');
    }
    // the 404 runs the column edge to edge, unless the screen is too short to hold it and the row under it
    var n = document.querySelector('.nf-n');
    if (n) {
      n.style.fontSize = '100px';
      var col = n.parentElement.clientWidth - parseFloat(getComputedStyle(n.parentElement).paddingLeft) - parseFloat(getComputedStyle(n.parentElement).paddingRight);
      var m = n.parentElement, ms = getComputedStyle(m), t = m.querySelector('.nf-t');
      var room = innerHeight - document.querySelector('.top').offsetHeight - parseFloat(ms.paddingTop) - parseFloat(ms.paddingBottom)
        - (t ? t.offsetHeight + parseFloat(getComputedStyle(t).marginTop) : 0);
      // a phone scrolls if it must; only a desk holds the poster to one screen's height
      var desk = matchMedia('(min-width: 1024px) and (min-height: 560px)').matches;
      n.style.fontSize = Math.min(100 * col / n.offsetWidth, desk ? room / .78 : Infinity) + 'px';
    }
    document.querySelectorAll('main h1:not(.nf-n)').forEach(function (h) {
      h.style.fontSize = '';
      var fs = parseFloat(getComputedStyle(h).fontSize);
      while (h.scrollWidth > h.clientWidth + 1 && fs > 18) { fs -= 1; h.style.fontSize = fs + 'px'; }
    });
    var b = document.querySelector('.sign b'), f = document.querySelector('.sign'), nav = document.querySelector('.foot nav');
    if (b && f) {
      var desk = matchMedia('(min-width: 1024px) and (min-height: 560px)').matches, cs = getComputedStyle(f);
      var room = desk ? nav.offsetWidth : f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      b.style.fontSize = '100px';
      var fs = 100 * room / b.offsetWidth;
      if (desk) fs = Math.min(fs, (nav.offsetHeight - f.querySelector('small').offsetHeight - 4) / .8);
      b.style.fontSize = fs + 'px';
    }
  }
  fit();
  document.fonts && document.fonts.ready.then(fit);
  addEventListener('resize', fit);
  document.querySelectorAll('[data-lang]').forEach(function (a) {
    a.addEventListener('click', function () { document.cookie = 'lw_lang=' + a.dataset.lang + '; Path=/; Max-Age=31536000; SameSite=Lax; Secure'; });
  });
})();
