'use strict';
// The product film (/js/film.js): chapter bar that tracks playback, click to
// jump, pause button, plays only while in view and only after page load. Reduced motion: it never starts
// by itself; the poster shows until someone presses play or a chapter.
(function () {
  var auto = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  [].forEach.call(document.querySelectorAll('.film'), function (film) {
  var v = film.querySelector('.film-video'), btn = film.querySelector('.film-toggle');
  var starts = film.getAttribute('data-chapters').split(',').map(Number), len = Number(film.getAttribute('data-length'));
  var items = [].slice.call(film.querySelectorAll('.film-chapters button'));
  var bars = items.map(function (b) { return b.querySelector('.fc-bar i'); });
  var userPaused = false, tick = 0, last = -1, inView = false;
  function paint() {
    var t = v.currentTime, i = 0;
    for (var k = 0; k < starts.length; k++) if (t >= starts[k]) i = k;
    var end = i + 1 < starts.length ? starts[i + 1] : len;
    var p = Math.min(1, Math.max(0, (t - starts[i]) / (end - starts[i])));
    for (var n = 0; n < items.length; n++) {
      if (n !== i) bars[n].style.transform = '';
      items[n].classList.toggle('is-on', n === i);
      items[n].classList.toggle('is-done', n < i);
    }
    bars[i].style.transform = 'scaleX(' + p.toFixed(4) + ')';
    if (i !== last) { last = i; items.forEach(function (b, n) { b.setAttribute('aria-current', n === i ? 'step' : 'false'); }); }
  }
  function sync() {
    var playing = !v.paused && !v.ended;
    film.classList.toggle('is-paused', !playing);
    btn.setAttribute('aria-label', playing ? 'Pause the tour' : 'Play the tour');
    clearInterval(tick); paint(); if (playing) tick = setInterval(paint, 100);
  }
  function play() { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  v.addEventListener('play', sync); v.addEventListener('pause', sync); v.addEventListener('seeked', paint);
  btn.hidden = false;
  btn.addEventListener('click', function () { if (v.paused) { userPaused = false; play(); } else { userPaused = true; v.pause(); } });
  items.forEach(function (b, n) {
    b.addEventListener('click', function () { v.currentTime = starts[n] + 0.01; userPaused = false; play(); paint(); });
  });
  // Start only once the page has finished loading, so the film never competes
  // with the first paint; the poster shows until then.
  var ready = false;
  function arm() { setTimeout(function () { ready = true; if (inView && !userPaused && auto) play(); }, 400); }
  if (document.readyState === 'complete') arm(); else window.addEventListener('load', arm);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        inView = e.isIntersecting;
        if (!inView) { if (!v.paused) v.pause(); }
        else if (!userPaused && auto && ready) play();
      });
    }, { threshold: 0.25 }).observe(v);
  }
  sync();
  });
})();
