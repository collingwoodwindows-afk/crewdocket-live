// The homepage "Tap Done" demo. Vanilla, no dependencies; works with the CSP (script-src 'self').
(function () {
  var root = document.querySelector('[data-demo]');
  if (!root) return;
  var wrap = root.closest('.tryit');
  var steps = wrap.querySelectorAll('.tryit-steps li');
  var replay = wrap.querySelector('.tryit-replay');
  var done = root.querySelector('.da-done');
  var inv = root.querySelector('.da-sheet');
  var send = root.querySelector('.da-send');
  var toast = root.querySelector('.da-toast');
  var pill = root.querySelector('.da-pill');
  var pay = root.querySelector('.da-paynum');
  var paysub = root.querySelector('.da-paysub');
  var timers = [];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mark(n) { for (var i = 0; i < steps.length; i++) steps[i].classList.toggle('on', i < n); }
  function later(fn, ms) { timers.push(setTimeout(fn, reduce ? 0 : ms)); }
  // A day already under way: one job done this morning ($105), Rosalie's adds $57.
  var START = 105, AFTER = 162;
  function countTo(el, from, to, ms) {
    if (reduce) { el.textContent = '$' + to; return; }
    var t0 = null;
    function tick(t) { if (!t0) t0 = t; var p = Math.min(1, (t - t0) / ms); el.textContent = '$' + Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
  }
  function reset() {
    timers.forEach(clearTimeout); timers = [];
    done.textContent = 'Mark done'; done.classList.remove('is-done'); done.disabled = false; done.setAttribute('data-state', 'pulse');
    inv.hidden = true; inv.classList.remove('away'); toast.hidden = true;
    send.textContent = 'Send to Rosalie'; send.classList.remove('is-sent'); send.disabled = false; send.removeAttribute('data-state');
    pill.textContent = 'Ready to send'; pill.classList.remove('paid');
    pay.textContent = '$' + START; pay.classList.remove('up'); paysub.innerHTML = '2 jobs &middot; 1 done';
    replay.hidden = true; mark(0);
  }
  done.addEventListener('click', function () {
    if (done.disabled) return;
    done.disabled = true; done.removeAttribute('data-state'); done.classList.add('is-done'); done.textContent = 'Done ✓';
    paysub.innerHTML = '2 jobs &middot; 2 done'; mark(1);
    later(function () { inv.hidden = false; mark(2); send.setAttribute('data-state', 'pulse'); }, 450);
  });
  send.addEventListener('click', function () {
    if (send.disabled) return;
    send.disabled = true; send.removeAttribute('data-state'); send.classList.add('is-sent'); send.textContent = 'Sent · Rosalie opened it';
    mark(3);
    later(function () { toast.hidden = false; pill.textContent = 'Paid in full'; pill.classList.add('paid'); mark(4); }, 1300);
    // the invoice slides away, back to Today, and the day's pay counts up
    later(function () { inv.classList.add('away'); }, 2900);
    later(function () { inv.hidden = true; toast.hidden = true; pay.classList.add('up'); countTo(pay, START, AFTER, 900); mark(5); replay.hidden = false; }, 3400);
  });
  replay.addEventListener('click', reset);
  reset();
})();

