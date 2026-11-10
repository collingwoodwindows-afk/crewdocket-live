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

  var FIELDS = ['biz', 'phone', 'cust', 'cust-addr', 'cust-phone', 'cust-email', 'no', 'days', 'dep', 'prov', 'note'];
  var TIERS = ['Good', 'Better', 'Best', 'Premium'];
  var MAX_PKGS = 4, MAX_EXTRAS = 12;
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
    var pick = 1, chosen = {}, logo = '', seq = 0;
    var pkgBox = $('qm-pkgs'), xBox = $('qm-xs');
    function pkgRow(p) {
      var n = ++seq, row = document.createElement('div');
      row.className = 'qm-pkg';
      row.innerHTML = '<div class="qm-pkg-head"><span class="qm-tier"></span><button type="button" class="inv-link qm-del">Remove</button></div>' +
        '<div class="calc-grid">' +
          '<div class="calc-field"><label for="qm-p' + n + '-n">Name</label><input id="qm-p' + n + '-n" type="text" autocomplete="off" data-k="name"></div>' +
          '<div class="calc-field"><label for="qm-p' + n + '-p">Price before tax ($)</label><input id="qm-p' + n + '-p" type="text" inputmode="decimal" autocomplete="off" data-k="price"></div>' +
          '<div class="calc-field inv-span"><label for="qm-p' + n + '-i">What&rsquo;s included <span class="opt">one per line</span></label><textarea id="qm-p' + n + '-i" rows="3" data-k="inc"></textarea></div>' +
        '</div>';
      row.querySelector('[data-k="name"]').value = p.name || '';
      row.querySelector('[data-k="price"]').value = p.price || '';
      row.querySelector('[data-k="inc"]').value = p.inc || '';
      row.querySelector('.qm-del').addEventListener('click', function () {
        var idx = Array.prototype.indexOf.call(pkgBox.children, row);
        row.remove();
        if (pick === idx) pick = 0; else if (pick > idx) pick--;
        relabel(); render();
      });
      pkgBox.appendChild(row);
      return row;
    }
    function xRow(x) {
      var n = ++seq, row = document.createElement('div');
      row.className = 'inv-line qm-xline';
      row.innerHTML = '<div class="calc-field inv-desc"><label for="qm-x' + n + '-n">Extra</label><input id="qm-x' + n + '-n" type="text" autocomplete="off" data-k="name"></div>' +
        '<div class="calc-field inv-price"><label for="qm-x' + n + '-p">Price ($)</label><input id="qm-x' + n + '-p" type="text" inputmode="decimal" autocomplete="off" data-k="price"></div>' +
        '<button type="button" class="inv-x" aria-label="Remove this extra">×</button>';
      row.querySelector('[data-k="name"]').value = x.name || '';
      row.querySelector('[data-k="price"]').value = x.price || '';
      row.querySelector('.inv-x').addEventListener('click', function () { chosen = {}; row.remove(); relabel(); render(); });
      xBox.appendChild(row);
      return row;
    }
    // Labels and limits follow the count: one package reads as "Your price".
    function relabel() {
      var rows = pkgBox.querySelectorAll('.qm-pkg');
      Array.prototype.forEach.call(rows, function (r, i) {
        r.querySelector('.qm-tier').textContent = rows.length === 1 ? 'Your price' : (TIERS[i] || 'Choice ' + (i + 1));
        r.querySelector('.qm-del').hidden = rows.length === 1;
      });
      $('qm-add-pkg').hidden = rows.length >= MAX_PKGS;
      $('qm-add-x').hidden = xBox.querySelectorAll('.qm-xline').length >= MAX_EXTRAS;
    }

    function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
    function readPkgs() {
      return Array.prototype.map.call(pkgBox.querySelectorAll('.qm-pkg'), function (r) {
        return { name: r.querySelector('[data-k="name"]').value, price: r.querySelector('[data-k="price"]').value, inc: r.querySelector('[data-k="inc"]').value };
      });
    }
    function readExtras() {
      return Array.prototype.map.call(xBox.querySelectorAll('.qm-xline'), function (r) {
        return { name: r.querySelector('[data-k="name"]').value, price: r.querySelector('[data-k="price"]').value };
      });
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
      var s = { pkgs: readPkgs(), extras: readExtras(), pick: pick, pst: pst.checked, notax: notax.checked, logo: logo };
      FIELDS.forEach(function (f) { s[f] = $('qm-' + f).value; });
      return s;
    }
    function apply(s) {
      FIELDS.forEach(function (f) { if (s[f] != null) $('qm-' + f).value = s[f]; });
      var pk = (s.pkgs || EX.pkgs).filter(function (k) { return k && (k.name || k.price || k.inc); });
      var xs = (s.extras || EX.extras).filter(function (x) { return x && (x.name || x.price); });
      pkgBox.innerHTML = ''; xBox.innerHTML = '';
      (pk.length ? pk : [{}]).slice(0, MAX_PKGS).forEach(pkgRow);
      xs.slice(0, MAX_EXTRAS).forEach(xRow);
      // The logo: this tool's own, or the one added in the invoice maker.
      logo = s.logo || '';
      if (!logo) { try { logo = (JSON.parse(localStorage.getItem('cd-invoice-maker-v1') || '{}') || {}).logo || ''; } catch (e) { logo = ''; } }
      relabel();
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
      var depPct = Math.max(0, Math.min(100, num(s.dep) || 0));
      var deposit = depPct ? Math.round(t.total * depPct) / 100 : 0;
      var single = pkgs.length === 1;
      var contact = [s['cust-phone'], s['cust-email']].filter(Boolean).map(esc).join(' · ');
      $('qm-logo-x').hidden = !logo;

      paper.innerHTML =
        '<header class="qp-head">' + (logo ? '<img class="ip-logo-img" alt="" src="' + esc(logo) + '">' : '<span class="ip-logo" aria-hidden="true">' + esc(ini) + '</span>') + '<div class="ip-biz"><b>' + (esc(s.biz) || 'Your business') + '</b>' + (s.phone ? '<span>' + esc(s.phone) + '</span>' : '') + '</div>' +
          '<div class="ip-no"><span>Quote</span><b>#' + (esc(s.no) || '1') + '</b></div></header>' +
        '<div class="qp-for"><span>For ' + (esc(s.cust) || 'your customer') + (s['cust-addr'] ? ' · ' + esc(s['cust-addr']) : '') + (contact ? '<br>' + contact : '') + '</span>' + (until ? '<em>Good until ' + esc(until) + '</em>' : '') + '</div>' +
        '<h2 class="qp-h">' + (single ? 'Your quote' : 'Pick what suits you') + '</h2>' +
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
          '<tr class="ip-total"><td>Total</td><td>' + money(t.total) + '</td></tr>' +
          (deposit ? '<tr><td>Deposit to book (' + esc(String(depPct)) + '%)</td><td>' + money(deposit) + '</td></tr>' : '') + '</tbody></table>' +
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
    // "Type it like you'd text it": the described job becomes the packages and extras.
    if (window.CDSayIt) window.CDSayIt({
      el: $('qm-sayit'), tool: 'quote',
      example: 'marguerite han, 88 pretty river. outside only 240, in and out 395, the works with screens and tracks 520. eaves extra 160',
      apply: function (f) {
        if (f.customer) $('qm-cust').value = f.customer;
        if (f.address) $('qm-cust-addr').value = f.address;
        if (f.phone) $('qm-cust-phone').value = f.phone;
        if (f.email) $('qm-cust-email').value = f.email;
        if (f.packages && f.packages.length) {
          pkgBox.innerHTML = '';
          f.packages.slice(0, MAX_PKGS).forEach(function (p) { pkgRow({ name: p.name, price: p.price ? String(p.price) : '', inc: (p.included || []).join('\n') }); });
          pick = f.packages.length >= 2 ? 1 : 0;
          xBox.innerHTML = ''; chosen = {};
          (f.extras || []).slice(0, MAX_EXTRAS).forEach(function (x) { xRow({ name: x.name, price: x.price ? String(x.price) : '' }); });
        } else if (f.extras && f.extras.length) {
          xBox.innerHTML = ''; chosen = {};
          f.extras.slice(0, MAX_EXTRAS).forEach(function (x) { xRow({ name: x.name, price: x.price ? String(x.price) : '' }); });
        }
        if (f.deposit_pct) $('qm-dep').value = String(f.deposit_pct);
        if (f.note) $('qm-note').value = f.note;
        relabel(); render();
      }
    });
    $('qm-add-pkg').addEventListener('click', function () { var r = pkgRow({}); relabel(); r.querySelector('input').focus(); render(); });
    $('qm-add-x').addEventListener('click', function () { var r = xRow({}); relabel(); r.querySelector('input').focus(); render(); });
    $('qm-logo-in').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      if (f.size > 1.5e6) { alert('That logo is over 1.5 MB. Try a smaller image.'); this.value = ''; return; }
      var rd = new FileReader();
      rd.onload = function () { logo = String(rd.result); render(); };
      rd.readAsDataURL(f);
      this.value = '';
    });
    $('qm-logo-x').addEventListener('click', function () { logo = ''; render(); });
    $('qm-print').addEventListener('click', function () { if (window.CDTrack) window.CDTrack('tool_print'); window.print(); });
    // Hand the quote, as the customer has it picked right now, to /files.
    $('qm-save').addEventListener('click', function () {
      if (window.CDTrack) window.CDTrack('save_files');
      var s = state(), p = parts();
      var pk = s.pkgs[pick] || s.pkgs.filter(function (k) { return k.name || k.price; })[0] || {};
      var picked = s.extras.map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return chosen[o.i] && (o.x.name || o.x.price); });
      var lines = [{ desc: pk.name || 'Package', qty: 1, price: num(pk.price) }].concat(picked.map(function (o) { return { desc: o.x.name || 'Extra', qty: 1, price: num(o.x.price) }; }));
      var t = quoteTotal(pk.price, picked.map(function (o) { return o.x.price; }), p);
      var days = parseInt(s.days, 10), exp = '';
      if (days > 0) { var d = new Date(); d.setDate(d.getDate() + days); exp = d.toISOString().slice(0, 10); }
      var item = { kind: 'quote', at: Date.now(), data: {
        customer: s.cust, address: s['cust-addr'], phone: s['cust-phone'], email: s['cust-email'], title: pk.name || '', expires: exp,
        note: [s.note, num(s.dep) > 0 ? 'Deposit to book: ' + Math.min(100, num(s.dep)) + '%.' : ''].filter(Boolean).join(' '),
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
