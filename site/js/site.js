// crewdocket.com — the only script on the site. Everything works without it;
// it adds three touches: the header's hairline once you scroll, a phone menu
// that closes when you pick something, and sections that ease in.
(function () {
  var root = document.documentElement;
  var reveals = [].slice.call(document.querySelectorAll('.reveal'));

  function show(el) { el.classList.add('in'); }
  function inView(el, slack) {
    var r = el.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    return r.top < vh * (slack || 0.94) && r.bottom > 0;
  }
  function sweep() {
    for (var i = reveals.length - 1; i >= 0; i--) {
      if (inView(reveals[i])) { show(reveals[i]); reveals.splice(i, 1); }
    }
  }

  // What's already on screen is marked shown BEFORE hiding is switched on,
  // so nothing you can see ever blinks out.
  sweep();
  root.classList.add('js');

  // Two ways in, so a section can't be left blank: the observer, and a
  // scroll sweep for anything it misses (a jump to an anchor, a fast fling).
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.01 });
    reveals.forEach(function (el) { io.observe(el); });
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { ticking = false; sweep(); });
  }, { passive: true });
  window.addEventListener('hashchange', function () { setTimeout(sweep, 50); });
  // Belt and braces: after the page has settled, nothing in view stays hidden.
  window.addEventListener('load', function () { setTimeout(sweep, 400); });

  // ─── Where this visitor came from, carried to signup ──────────────────
  // Each "Start free" button names itself (?ref=site-hero…). A visitor who
  // ARRIVED with a tag — from a customer's quote page (?ref=made-with-…), a
  // post (?utm_source=reddit), another site — keeps that tag instead, so the
  // platform view counts the channel, not the button. Kept for this visit
  // only (sessionStorage), and only short plain tags.
  (function carrySource() {
    var clean = function (v) { v = String(v || '').trim().toLowerCase().slice(0, 40); return /^[a-z0-9][a-z0-9._-]*$/.test(v) ? v : ''; };
    var keys = ['ref', 'utm_source', 'utm_medium', 'utm_campaign'];
    var src = {};
    try { src = JSON.parse(sessionStorage.getItem('cd:src') || '{}') || {}; } catch (e) { src = {}; }
    var p = new URLSearchParams(location.search);
    var fresh = {};
    keys.forEach(function (k) { var v = clean(p.get(k)); if (v) fresh[k] = v; });
    if (!Object.keys(fresh).length && document.referrer) {
      try {
        var host = new URL(document.referrer).hostname.replace(/^www\./, '');
        if (host && !/(^|\.)crewdocket\.(com|web\.app|firebaseapp\.com)$/.test(host)) fresh.utm_source = clean(host);
      } catch (e) { /* not a URL */ }
    }
    if (Object.keys(fresh).length && !Object.keys(src).length) {
      src = fresh;
      try { sessionStorage.setItem('cd:src', JSON.stringify(src)); } catch (e) { /* no storage */ }
    }
    if (!Object.keys(src).length) return;
    [].slice.call(document.querySelectorAll('a[href^="https://app.crewdocket.com/#/signup"]')).forEach(function (a) {
      var q = new URLSearchParams();
      keys.forEach(function (k) { if (src[k]) q.set(k, src[k]); });
      a.href = 'https://app.crewdocket.com/#/signup?' + q.toString();
    });
  })();

  var head = document.querySelector('.site-head');
  if (head) {
    var onScroll = function () { head.classList.toggle('scrolled', window.scrollY > 8); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  var menu = document.querySelector('.menu');
  if (menu) {
    menu.addEventListener('click', function (e) {
      if (e.target.closest('.menu-panel a')) menu.removeAttribute('open');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.hasAttribute('open')) {
        menu.removeAttribute('open');
        menu.querySelector('summary').focus();
      }
    });
    document.addEventListener('click', function (e) {
      if (menu.hasAttribute('open') && !menu.contains(e.target)) menu.removeAttribute('open');
    });
    var wide = window.matchMedia('(min-width: 901px)');
    var close = function (m) { if (m.matches) menu.removeAttribute('open'); };
    if (wide.addEventListener) wide.addEventListener('change', close);
  }
})();

// Looping product videos: honour "reduce motion" (stay on the poster frame).
(function () {
  if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  [].forEach.call(document.querySelectorAll('video[autoplay]'), function (v) { v.removeAttribute('autoplay'); v.pause(); });
})();

// One profile across the free tools. What someone types into a tool (business name,
// trade) is kept on this device only, and every "Start free" link carries it into
// sign-up, which fills in the business name and skips the trade step.
// window.CDProfile.set({ biz, trade }) is called by the tools.
(function () {
  var KEY = 'cd-profile';
  var TRADES = ['window-cleaning', 'pressure-washing', 'gutters', 'landscaping', 'snow-removal', 'holiday-lighting', 'painting', 'pools', 'property-maintenance'];
  function get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function b64url(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decorate() {
    var p = get();
    var biz = String(p.biz || '').trim().slice(0, 80);
    var trade = TRADES.indexOf(p.trade) !== -1 ? p.trade : '';
    [].forEach.call(document.querySelectorAll('a[href*="app.crewdocket.com/#/signup"]'), function (a) {
      if (!a.dataset.base) a.dataset.base = a.getAttribute('href');
      var base = a.dataset.base, q = base.indexOf('?');
      var params = new URLSearchParams(q === -1 ? '' : base.slice(q + 1));
      var from = params.get('ref') || '';
      // Keep where they came from, but say which trade so sign-up can skip that step.
      if (trade && !/^site-trade-/.test(from)) { params.set('ref', 'site-trade-' + trade); if (from) params.set('utm_source', from); }
      if (biz) params.set('biz', biz); else params.delete('biz');
      // Work they made in a free tool rides along; sign-up turns it into their first customer and job.
      if (p.starter && p.starterAt && Date.now() - p.starterAt < 7 * 864e5) params.set('starter', b64url(JSON.stringify(p.starter))); else params.delete('starter');
      a.setAttribute('href', (q === -1 ? base : base.slice(0, q)) + '?' + params.toString());
    });
    // The sample business opens with their name on it.
    [].forEach.call(document.querySelectorAll('a[href^="https://crewdocket-demo.web.app"]'), function (a) {
      a.setAttribute('href', 'https://crewdocket-demo.web.app/' + (biz ? '?biz=' + encodeURIComponent(biz) : ''));
    });
  }
  // No name yet? Ask once, optionally, before opening the sample business.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="https://crewdocket-demo.web.app"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    if (String(get().biz || '').trim() || get().demoAsked) return;
    var dlg = document.getElementById('demo-name');
    if (!dlg || typeof dlg.showModal !== 'function') return;
    e.preventDefault();
    dlg.showModal();
    var input = dlg.querySelector('input');
    setTimeout(function () { input.focus(); }, 30);
    dlg.onclose = function () {
      var go = dlg.returnValue;
      if (go !== 'open' && go !== 'skip') return;
      set({ demoAsked: true });
      if (go === 'open' && input.value.trim()) set({ biz: input.value.trim().slice(0, 60) });
      window.location.href = a.getAttribute('href');
    };
  });
  function set(o) {
    var p = get();
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) p[k] = o[k];
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* not remembered; links still work */ }
    decorate();
  }
  window.CDProfile = { get: get, set: set, trades: TRADES };
  if (!document.getElementById('demo-name') && document.querySelector('a[href^="https://crewdocket-demo.web.app"]')) {
    var d = document.createElement('dialog');
    d.id = 'demo-name'; d.className = 'demo-name'; d.setAttribute('aria-labelledby', 'demo-name-h');
    d.innerHTML = '<form method="dialog"><h2 id="demo-name-h">See it as your business</h2>' +
      '<p>Put your business name on the sample and every quote, invoice and text in it will carry it. Nothing is saved or sent.</p>' +
      '<label for="demo-name-in">Business name <span>optional</span></label><input id="demo-name-in" type="text" autocomplete="organization" maxlength="60" placeholder="e.g. Northshore Eaves &amp; Gutters">' +
      '<div class="demo-name-row"><button class="btn btn-primary btn-sm" value="open">Open the sample</button><button class="btn btn-glass btn-sm" value="skip">Skip</button></div></form>';
    document.body.appendChild(d);
  }
  var here = document.body && document.body.getAttribute('data-trade');
  if (here && TRADES.indexOf(here) !== -1) set({ trade: here });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorate); else decorate();
})();

// First-party counting: one number added to a daily total per event, sent to
// our own server. No cookies, no ids, nothing about the person. Only on the
// real site, so previews and local testing don't count.
(function () {
  var LIVE = /^(www\.)?crewdocket\.com$/.test(location.hostname);
  var URL_ = 'https://us-central1-crewdocket.cloudfunctions.net/track';
  function send(e, extra) {
    if (!LIVE || !navigator.sendBeacon) return;
    try {
      var body = JSON.stringify(Object.assign({ e: e, p: location.pathname }, extra || {}));
      navigator.sendBeacon(URL_, new Blob([body], { type: 'text/plain' }));
    } catch (err) { /* counting never breaks the page */ }
  }
  window.CDTrack = send;
  send('view');
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href.indexOf('app.crewdocket.com/#/signup') !== -1) {
      var m = /[?&]ref=([a-z0-9-]+)/.exec(href);
      send('start_free', m ? { r: m[1] } : null);
    } else if (href.indexOf('crewdocket-demo.web.app') !== -1) send('demo');
  }, true);
})();
