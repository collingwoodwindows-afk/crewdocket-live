// The homepage "Tap Done" demo. Vanilla, no dependencies; works with the CSP (script-src 'self').
(function () {
  var root = document.querySelector('[data-demo]');
  if (!root) return;
  var wrap = root.closest('.tryit');
  var steps = wrap.querySelectorAll('.tryit-steps li');
  var replay = wrap.querySelector('.tryit-replay');
  var done = root.querySelector('.da-done');
  var inv = root.querySelector('.da-inv');
  var send = root.querySelector('.da-send');
  var toast = root.querySelector('.da-toast');
  var pill = root.querySelector('.da-pill');
  var pay = root.querySelector('.da-paynum');
  var paysub = root.querySelector('.da-paysub');
  var timers = [];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mark(n) { for (var i = 0; i < steps.length; i++) steps[i].classList.toggle('on', i < n); }
  function later(fn, ms) { timers.push(setTimeout(fn, reduce ? 0 : ms)); }
  function countTo(el, to, ms) {
    if (reduce) { el.textContent = '$' + to; return; }
    var t0 = null;
    function tick(t) { if (!t0) t0 = t; var p = Math.min(1, (t - t0) / ms); el.textContent = '$' + Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
  }
  function reset() {
    timers.forEach(clearTimeout); timers = [];
    done.textContent = 'Mark done'; done.classList.remove('is-done'); done.disabled = false; done.setAttribute('data-state', 'pulse');
    inv.hidden = true; toast.hidden = true;
    send.textContent = 'Send to Rosalie'; send.classList.remove('is-sent'); send.disabled = false; send.removeAttribute('data-state');
    pill.textContent = 'Built'; pill.classList.remove('paid');
    pay.textContent = '$0'; pay.classList.remove('up'); paysub.innerHTML = '1 job &middot; 0 done';
    replay.hidden = true; mark(0);
  }
  done.addEventListener('click', function () {
    if (done.disabled) return;
    done.disabled = true; done.removeAttribute('data-state'); done.classList.add('is-done'); done.textContent = 'Done ✓';
    paysub.innerHTML = '1 job &middot; 1 done'; mark(1);
    later(function () { inv.hidden = false; mark(2); send.setAttribute('data-state', 'pulse'); }, 450);
  });
  send.addEventListener('click', function () {
    if (send.disabled) return;
    send.disabled = true; send.removeAttribute('data-state'); send.classList.add('is-sent'); send.textContent = 'Sent · Rosalie opened it';
    mark(3);
    later(function () { toast.hidden = false; pill.textContent = 'Paid'; pill.classList.add('paid'); mark(4); }, 1300);
    later(function () { pay.classList.add('up'); countTo(pay, 57, 900); mark(5); replay.hidden = false; }, 2200);
  });
  replay.addEventListener('click', reset);
  reset();
})();

// Hero film: chapter bar that tracks playback, click to jump, pause button,
// and pause while scrolled out of view. Reduced motion: site.js stops autoplay,
// so the poster shows and the film only plays when someone asks it to.
(function () {
  var film = document.querySelector('.film');
  if (!film) return;
  var v = film.querySelector('.film-video'), btn = film.querySelector('.film-toggle');
  var starts = film.getAttribute('data-chapters').split(',').map(Number), len = Number(film.getAttribute('data-length'));
  var items = [].slice.call(film.querySelectorAll('.film-chapters button'));
  var bars = items.map(function (b) { return b.querySelector('.fc-bar i'); });
  var userPaused = false, raf = 0, last = -1;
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
  function loop() { paint(); raf = requestAnimationFrame(loop); }
  function sync() {
    var playing = !v.paused && !v.ended;
    film.classList.toggle('is-paused', !playing);
    btn.setAttribute('aria-label', playing ? 'Pause the tour' : 'Play the tour');
    cancelAnimationFrame(raf); if (playing) loop(); else paint();
  }
  function play() { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  v.addEventListener('play', sync); v.addEventListener('pause', sync); v.addEventListener('seeked', paint);
  btn.hidden = false;
  btn.addEventListener('click', function () { if (v.paused) { userPaused = false; play(); } else { userPaused = true; v.pause(); } });
  items.forEach(function (b, n) {
    b.addEventListener('click', function () { v.currentTime = starts[n] + 0.01; userPaused = false; play(); paint(); });
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) { if (!v.paused) v.pause(); }
        else if (!userPaused && v.hasAttribute('autoplay')) play();
      });
    }, { threshold: 0.25 }).observe(v);
  }
  sync();
})();
