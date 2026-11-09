// The free quote maker (/quote-maker). Good / Better / Best packages plus extras.
// The preview is the customer's side: they pick a package, tick extras, and the
// total follows. Everything stays in this browser (localStorage).
(function () {
  'use strict';
  var KEY = 'cd-quote-maker-v1';
  var round = function (n) { return Math.round((n + Number.EPSILON) * 100) / 100; };
  var num = function (v) { var s = String(v == null ? '' : v).replace(/[$,\s]/g, ''); if (s === '') return 0; var n = Number(s); return isFinite(n) ? n : NaN; };
  var money = function (n) { return Math.abs(n).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' }).replace('CA$', '$'); };
  var pct = function (r) { return (Math.round(r * 100000) / 1000).toString() + '%'; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (id) { return document.getElementById(id); };

  function quoteTotal(pkgPrice, extras, parts) {
    var sub = round(num(pkgPrice) + extras.reduce(function (s, e) { return s + num(e); }, 0));
    var taxes = parts.map(function (t) { return { name: t.name, rate: t.rate, amount: round(sub * t.rate) }; });
    return { sub: sub, taxes: taxes, total: round(sub + taxes.reduce(function (s, t) { return s + t.amount; }, 0)) };
  }
  if (typeof window !== 'undefined') window.CDQuote = { total: quoteTotal };
  if (typeof document === 'undefined') return;

  var FIELDS = ['biz', 'phone', 'cust', 'cust-addr', 'no', 'days', 'prov', 'note'];
  var EX = {
    pkgs: [
      { name: 'Outside', price: '240', inc: 'All windows, outside\nFrames and sills wiped' },
      { name: 'Inside and out', price: '395', inc: 'All windows, both sides\nFrames and sills wiped\nScreens brushed' },
      { name: 'The works', price: '520', inc: 'All windows, both sides\nScreens washed\nTracks vacuumed and wiped\nSkylights' }
    ],
    extras: [{ name: 'Eavestrough cleaning', price: '160' }, { name: 'Hard-water stain removal', price: '85' }],
    pick: 1
  };

  function wire() {
    var form = $('qm-form'); if (!form) return;
    var paper = $('qm-paper'), prov = $('qm-prov'), pst = $('qm-pst'), notax = $('qm-notax');
    var pick = 1, chosen = {};

    function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
    function readPkgs() {
      return [0, 1, 2].map(function (i) { return { name: $('qm-p' + i + '-name').value, price: $('qm-p' + i + '-price').value, inc: $('qm-p' + i + '-inc').value }; });
    }
    function readExtras() {
      return [0, 1, 2].map(function (i) { return { name: $('qm-x' + i + '-name').value, price: $('qm-x' + i + '-price').value }; });
    }
    function parts() {
      var o = prov.options[prov.selectedIndex];
      var list = JSON.parse(o.getAttribute('data-parts') || '[]');
      var pName = o.getAttribute('data-pst'), pRate = Number(o.getAttribute('data-pst-rate'));
      $('qm-pst-row').hidden = !pName || notax.checked;
      if (pName) $('qm-pst-name').textContent = pName + ' ' + pct(pRate);
      if (pName && pst.checked) list.push({ name: pName, rate: pRate });
      return notax.checked ? [] : list;
    }
    function state() {
      var s = { pkgs: readPkgs(), extras: readExtras(), pick: pick, pst: pst.checked, notax: notax.checked };
      FIELDS.forEach(function (f) { s[f] = $('qm-' + f).value; });
      return s;
    }
    function apply(s) {
      FIELDS.forEach(function (f) { if (s[f] != null) $('qm-' + f).value = s[f]; });
      var pk = s.pkgs || EX.pkgs, xs = s.extras || EX.extras;
      [0, 1, 2].forEach(function (i) {
        var p = pk[i] || {}; $('qm-p' + i + '-name').value = p.name || ''; $('qm-p' + i + '-price').value = p.price || ''; $('qm-p' + i + '-inc').value = p.inc || '';
        var x = xs[i] || {}; $('qm-x' + i + '-name').value = x.name || ''; $('qm-x' + i + '-price').value = x.price || '';
      });
      pick = typeof s.pick === 'number' ? s.pick : EX.pick;
      pst.checked = !!s.pst; notax.checked = !!s.notax;
    }

    function render() {
      var s = state(), p = parts();
      var pkgs = s.pkgs.map(function (k, i) { return { i: i, name: k.name, price: k.price, inc: k.inc }; }).filter(function (k) { return k.name || k.price; });
      if (!pkgs.some(function (k) { return k.i === pick; })) pick = pkgs.length ? pkgs[0].i : 0;
      var extras = s.extras.map(function (x, i) { return { i: i, name: x.name, price: x.price }; }).filter(function (x) { return x.name || x.price; });
      var bad = pkgs.concat(extras).some(function (k) { return !isFinite(num(k.price)); });
      if (bad) { paper.innerHTML = '<p class="inv-bad">Use numbers only in the prices.</p>'; return; }
      var cur = pkgs.filter(function (k) { return k.i === pick; })[0];
      var t = quoteTotal(cur ? cur.price : 0, extras.filter(function (x) { return chosen[x.i]; }).map(function (x) { return x.price; }), p);
      var days = parseInt(s.days, 10);
      var until = '';
      if (days > 0) { var d = new Date(); d.setDate(d.getDate() + days); until = d.toLocaleDateString('en-CA', { month: 'long', day: 'numeric' }); }
      var ini = String(s.biz || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();

      paper.innerHTML =
        '<header class="qp-head"><span class="ip-logo" aria-hidden="true">' + esc(ini) + '</span><div class="ip-biz"><b>' + (esc(s.biz) || 'Your business') + '</b>' + (s.phone ? '<span>' + esc(s.phone) + '</span>' : '') + '</div>' +
          '<div class="ip-no"><span>Quote</span><b>#' + (esc(s.no) || '1') + '</b></div></header>' +
        '<div class="qp-for"><span>For ' + (esc(s.cust) || 'your customer') + (s['cust-addr'] ? ' · ' + esc(s['cust-addr']) : '') + '</span>' + (until ? '<em>Good until ' + esc(until) + '</em>' : '') + '</div>' +
        '<h2 class="qp-h">Pick what suits you</h2>' +
        '<div class="qp-pkgs" role="radiogroup" aria-label="Packages">' + pkgs.map(function (k) {
          var inc = String(k.inc || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
          return '<button type="button" role="radio" class="qp-pkg' + (k.i === pick ? ' on' : '') + '" aria-checked="' + (k.i === pick) + '" data-pick="' + k.i + '">' +
            '<span class="qp-pkg-top"><b>' + (esc(k.name) || 'Package') + '</b><i>' + money(num(k.price)) + '</i></span>' +
            (inc.length ? '<ul>' + inc.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '') + '</button>';
        }).join('') + '</div>' +
        (extras.length ? '<h2 class="qp-h">Add anything?</h2><div class="qp-extras">' + extras.map(function (x) {
          return '<label class="qp-extra"><input type="checkbox" data-x="' + x.i + '"' + (chosen[x.i] ? ' checked' : '') + '><span>' + (esc(x.name) || 'Extra') + '</span><i>+' + money(num(x.price)) + '</i></label>';
        }).join('') + '</div>' : '') +
        '<table class="ip-sum qp-sum"><tbody><tr><td>' + (cur ? esc(cur.name) || 'Package' : 'Package') + (extras.some(function (x) { return chosen[x.i]; }) ? ' + extras' : '') + '</td><td>' + money(t.sub) + '</td></tr>' +
          t.taxes.map(function (x) { return '<tr><td>' + esc(x.name) + ' ' + pct(x.rate) + '</td><td>' + money(x.amount) + '</td></tr>'; }).join('') +
          '<tr class="ip-total"><td>Total</td><td>' + money(t.total) + '</td></tr></tbody></table>' +
        '<button type="button" class="qp-accept" id="qp-accept">Accept ' + money(t.total) + '</button>' +
        '<p class="qp-done" id="qp-done" hidden>That&rsquo;s the moment. In CrewDocket, your phone would buzz right now: <b>&ldquo;' + (esc(s.cust) || 'Your customer') + ' accepted quote #' + (esc(s.no) || '1') + '.&rdquo;</b></p>' +
        (s.note ? '<p class="ip-note">' + esc(s.note) + '</p>' : '');
      $('qm-jump-t').textContent = money(t.total);
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* not remembered */ }
    }

    paper.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pick]');
      if (b) { pick = Number(b.getAttribute('data-pick')); render(); var nb = paper.querySelector('[data-pick="' + pick + '"]'); if (nb) nb.focus(); return; }
      if (e.target.closest('#qp-accept')) { var d = $('qp-done'); d.hidden = false; d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    });
    paper.addEventListener('change', function (e) {
      var x = e.target.getAttribute('data-x'); if (x == null) return;
      chosen[x] = e.target.checked; render();
    });

    apply(load() || {});
    if (!$('qm-no').value) $('qm-no').value = '1006';
    form.addEventListener('input', function (e) {
      if (!window.CDProfile) return;
      if (e.target.id === 'qm-biz') window.CDProfile.set({ biz: e.target.value });
    });
    // 'input' covers typing, ticks and selects; re-rendering on 'change' too would
    // rebuild the preview mid-tap when a field blurs, and swallow the tap.
    form.addEventListener('input', render);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    $('qm-print').addEventListener('click', function () { window.print(); });
    // Hand the quote, as the customer has it picked right now, to /files.
    $('qm-save').addEventListener('click', function () {
      var s = state(), p = parts();
      var pk = s.pkgs[pick] || s.pkgs.filter(function (k) { return k.name || k.price; })[0] || {};
      var picked = s.extras.map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return chosen[o.i] && (o.x.name || o.x.price); });
      var lines = [{ desc: pk.name || 'Package', qty: 1, price: num(pk.price) }].concat(picked.map(function (o) { return { desc: o.x.name || 'Extra', qty: 1, price: num(o.x.price) }; }));
      var t = quoteTotal(pk.price, picked.map(function (o) { return o.x.price; }), p);
      var days = parseInt(s.days, 10), exp = '';
      if (days > 0) { var d = new Date(); d.setDate(d.getDate() + days); exp = d.toISOString().slice(0, 10); }
      var item = { kind: 'quote', at: Date.now(), data: {
        customer: s.cust, address: s['cust-addr'], note: s.note, title: pk.name || '', expires: exp,
        bullets: String(pk.inc || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean),
        lines: lines, tax: Math.round((t.total - t.sub) * 100) / 100
      } };
      try {
        var list = JSON.parse(localStorage.getItem('cd-files-pending') || '[]');
        list = (Array.isArray(list) ? list : []).filter(function (x) { return Date.now() - (x.at || 0) < 864e5; }).slice(-9);
        list.push(item);
        localStorage.setItem('cd-files-pending', JSON.stringify(list));
      } catch (e) { alert('Your browser blocked saving. Try again outside private browsing.'); return; }
      location.href = '/files';
    });
    var jump = $('qm-jump');
    if (jump && 'IntersectionObserver' in window) {
      var seen = { form: false, paper: false };
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { seen[e.target === paper ? 'paper' : 'form'] = e.isIntersecting; });
        jump.classList.toggle('away', !seen.form || seen.paper);
      }, { rootMargin: '0px 0px -25% 0px' });
      io.observe(form); io.observe(paper);
    }
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
