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

// Hero: the "Quote accepted" alert drops in when the customer taps Accept in the
// phone's video (5.3s), and clears as the loop returns to the quote. Only while the
// video is actually playing; otherwise the alert simply stays on screen.
(function () {
  var v = document.querySelector('.sh-video'), n = document.querySelector('.sh-notif');
  if (!v || !n) return;
  var stage = n.parentNode;
  function tick() { n.classList.toggle('on', v.currentTime > 5.45 && v.currentTime < 11.45); }
  v.addEventListener('playing', function () { stage.classList.add('is-live'); tick(); });
  v.addEventListener('timeupdate', tick);
  v.addEventListener('pause', function () { stage.classList.remove('is-live'); });
})();
