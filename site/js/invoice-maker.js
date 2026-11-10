// The free invoice maker (/invoice-maker). Everything stays in this browser:
// the draft lives in localStorage so the business details are there next time.
// Tax: each tax is worked from the subtotal and rounded to the cent, the way the
// app prints an invoice (same rule as js/tax-calc.js).
(function () {
  'use strict';
  var KEY = 'cd-invoice-maker-v1';
  var round = function (n) { return Math.round((n + Number.EPSILON) * 100) / 100; };
  var num = function (v) { var s = String(v == null ? '' : v).replace(/[$,\s]/g, ''); if (s === '') return 0; var n = Number(s); return isFinite(n) ? n : NaN; };
  var money = function (n) { return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' }).replace('CA$', '$'); };
  var pct = function (r) { return (Math.round(r * 100000) / 1000).toString() + '%'; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /** A discount as typed: "10%" is a share of the subtotal, "25" or "$25" is dollars. */
  function discountOf(raw, sub) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return 0;
    var isPct = /%$/.test(s);
    var n = num(s.replace(/%$/, ''));
    if (!isFinite(n) || n < 0) return NaN;
    var d = isPct ? round(sub * Math.min(n, 100) / 100) : round(n);
    return Math.min(d, sub);
  }
  /**
   * Lines → subtotal, less any discount, tax on what's left (each tax rounded
   * to the cent, as the app prints it), the total, and what's still owed after
   * anything already paid.
   */
  function totals(lines, parts, opts) {
    var o = opts || {};
    var sub = 0;
    for (var i = 0; i < lines.length; i++) {
      var q = num(lines[i].qty), p = num(lines[i].price);
      if (!isFinite(q) || !isFinite(p)) return null;
      sub += round(q * p);
    }
    sub = round(sub);
    var discount = discountOf(o.discount, sub);
    var paid = num(o.paid);
    if (!isFinite(discount) || !isFinite(paid) || paid < 0) return null;
    var taxable = round(sub - discount);
    var taxes = parts.map(function (t) { return { name: t.name, rate: t.rate, amount: round(taxable * t.rate) }; });
    var tax = round(taxes.reduce(function (s, t) { return s + t.amount; }, 0));
    var total = round(taxable + tax);
    return { sub: sub, discount: discount, taxable: taxable, taxes: taxes, tax: tax, total: total, paid: round(paid), balance: round(total - paid) };
  }
  if (typeof window !== 'undefined') window.CDInvoice = { totals: totals };
  if (typeof document === 'undefined') return;

  var $ = function (id) { return document.getElementById(id); };
  var FIELDS = ['biz', 'phone', 'email', 'addr', 'taxno', 'cust', 'cust-addr', 'cust-phone', 'cust-email', 'no', 'date', 'prov', 'due', 'disc', 'paid', 'etr', 'other', 'note'];
  var EXAMPLE_LINES = [
    { desc: 'Window cleaning · inside and out', qty: '24', price: '6.50' },
    { desc: 'Screen cleaning', qty: '12', price: '2.00' },
    { desc: 'Eavestrough cleaning', qty: '1', price: '160' }
  ];

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode or full: still works, just not remembered */ } }

  function today() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function prettyDate(iso, addDays) {
    if (!iso) return '';
    var p = iso.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2]);
    if (addDays) d.setDate(d.getDate() + addDays);
    return d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  }
  function initials(name) {
    var w = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase();
  }

  function wire() {
    var form = $('inv-form');
    if (!form) return;
    var linesBox = $('iv-lines'), paper = $('inv-paper');
    var prov = $('iv-prov'), pstRow = $('iv-pst-row'), pst = $('iv-pst'), notax = $('iv-notax');
    var logo = '';

    var lineSeq = 0;
    function lineRow(l) {
      var n = ++lineSeq;
      var row = document.createElement('div');
      row.className = 'inv-line';
      row.innerHTML =
        '<div class="calc-field inv-desc"><label for="iv-l' + n + '-d">What</label><input id="iv-l' + n + '-d" type="text" autocomplete="off" data-k="desc"></div>' +
        '<div class="calc-field inv-qty"><label for="iv-l' + n + '-q">Qty</label><input id="iv-l' + n + '-q" type="text" inputmode="decimal" autocomplete="off" data-k="qty"></div>' +
        '<div class="calc-field inv-price"><label for="iv-l' + n + '-p">Price ($)</label><input id="iv-l' + n + '-p" type="text" inputmode="decimal" autocomplete="off" data-k="price"></div>' +
        '<button type="button" class="inv-x" aria-label="Remove this line">×</button>';
      row.querySelector('[data-k="desc"]').value = l.desc || '';
      row.querySelector('[data-k="qty"]').value = l.qty == null ? '1' : l.qty;
      row.querySelector('[data-k="price"]').value = l.price || '';
      row.querySelector('.inv-x').addEventListener('click', function () {
        if (linesBox.children.length > 1) row.remove();
        else { row.querySelectorAll('input').forEach(function (i) { i.value = i.getAttribute('data-k') === 'qty' ? '1' : ''; }); }
        render();
      });
      linesBox.appendChild(row);
      return row;
    }
    function readLines() {
      return Array.prototype.map.call(linesBox.querySelectorAll('.inv-line'), function (r) {
        return { desc: r.querySelector('[data-k="desc"]').value, qty: r.querySelector('[data-k="qty"]').value, price: r.querySelector('[data-k="price"]').value };
      });
    }
    function parts() {
      var o = prov.options[prov.selectedIndex];
      var list = JSON.parse(o.getAttribute('data-parts') || '[]');
      var pName = o.getAttribute('data-pst'), pRate = Number(o.getAttribute('data-pst-rate'));
      pstRow.hidden = !pName || notax.checked;
      if (pName) $('iv-pst-name').textContent = pName + ' ' + pct(pRate);
      if (pName && pst.checked) list.push({ name: pName, rate: pRate });
      return notax.checked ? [] : list;
    }
    function state() {
      var s = { lines: readLines(), pst: pst.checked, notax: notax.checked, logo: logo };
      FIELDS.forEach(function (f) { s[f] = $('iv-' + f).value; });
      return s;
    }
    function apply(s) {
      FIELDS.forEach(function (f) { if (s[f] != null) $('iv-' + f).value = s[f]; });
      pst.checked = !!s.pst; notax.checked = !!s.notax;
      logo = s.logo || '';
      linesBox.innerHTML = '';
      (s.lines && s.lines.length ? s.lines : EXAMPLE_LINES).forEach(lineRow);
    }

    // Their own customer and work (never the example) become their first job if they sign up.
    var EXAMPLE_CUSTOMER = 'Rosalie Mbeki';
    function handOff(st, t) {
      var name = String(st.cust || '').trim();
      var lines = st.lines.filter(function (l) { return (l.desc || '').trim() && isFinite(num(l.price)); });
      var up = document.querySelector('.inv-upsell p');
      if (!window.CDProfile || !name || name === EXAMPLE_CUSTOMER || !lines.length) {
        if (up && up.dataset.base) up.innerHTML = up.dataset.base;
        return;
      }
      var first = lines[0].desc.trim();
      var service = (lines.length > 1 ? first + ' and ' + (lines.length - 1) + ' more' : first).slice(0, 120);
      var notes = lines.map(function (l) { var q = num(l.qty), p = num(l.price); return (q !== 1 ? l.qty + ' × ' : '') + l.desc.trim() + ' — ' + money(round(q * p)); }).join('\n');
      window.CDProfile.set({ starter: { client: { name: name.slice(0, 80), address: String(st['cust-addr'] || '').trim().slice(0, 140) }, work: { service: service, total: t.taxable, notes: notes.slice(0, 1000) } }, starterAt: Date.now() });
      if (up) {
        if (!up.dataset.base) up.dataset.base = up.innerHTML;
        up.innerHTML = '<b>Send it as a link instead.</b> Start free and ' + esc(name) + ' and this job are already in your account, one tap from a real invoice they open on their phone.';
      }
    }

    function render() {
      var s = state();
      var t = totals(s.lines.filter(function (l) { return l.desc || l.price; }), parts(), { discount: s.disc, paid: s.paid });
      $('iv-logo-x').hidden = !logo;
      if (!t) { paper.innerHTML = '<p class="inv-bad">Use numbers only in Qty, Price, Discount and Already paid.</p>'; return; }
      var paidUp = t.paid > 0 && t.balance <= 0;
      var due = Number(s.due) || 0;
      var lines = s.lines.filter(function (l) { return l.desc || l.price; }).map(function (l) {
        var q = num(l.qty), p = num(l.price), amt = round(q * p);
        var qtyNote = q !== 1 ? '<span>' + esc(l.qty) + ' × ' + money(p) + '</span>' : '';
        return '<tr><td>' + (esc(l.desc) || '<span class="inv-muted">Work</span>') + qtyNote + '</td><td>' + money(amt) + '</td></tr>';
      }).join('');
      var taxRows = t.taxes.map(function (x) { return '<tr><td>' + esc(x.name) + ' ' + pct(x.rate) + '</td><td>' + money(x.amount) + '</td></tr>'; }).join('');
      var contact = [s.phone, s.email].filter(Boolean).map(esc).join(' · ');
      paper.innerHTML =
        '<header class="ip-head">' +
          (logo ? '<img class="ip-logo-img" alt="" src="' + esc(logo) + '">' : '<span class="ip-logo" aria-hidden="true">' + esc(initials(s.biz)) + '</span>') +
          '<div class="ip-biz"><b>' + (esc(s.biz) || 'Your business') + '</b>' +
            (s.addr ? '<span>' + esc(s.addr) + '</span>' : '') + (contact ? '<span>' + contact + '</span>' : '') +
            (s.taxno && t.taxes.length ? '<span>GST/HST ' + esc(s.taxno) + '</span>' : '') + '</div>' +
          '<div class="ip-no"><span>Invoice</span><b>#' + (esc(s.no) || '1') + '</b></div>' +
        '</header>' +
        '<div class="ip-meta">' +
          '<div><span>Bill to</span><b>' + (esc(s.cust) || 'Customer') + '</b>' + (s['cust-addr'] ? '<em>' + esc(s['cust-addr']) + '</em>' : '') +
            ([s['cust-phone'], s['cust-email']].filter(Boolean).length ? '<em>' + [s['cust-phone'], s['cust-email']].filter(Boolean).map(esc).join(' · ') + '</em>' : '') + '</div>' +
          '<div><span>Date</span><b>' + esc(prettyDate(s.date)) + '</b></div>' +
          '<div><span>' + (paidUp ? 'Status' : 'Due') + '</span><b>' + (paidUp ? 'Paid in full' : due ? esc(prettyDate(s.date, due)) : 'On receipt') + '</b></div>' +
        '</div>' +
        '<table class="ip-lines"><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody>' + (lines || '<tr><td class="inv-muted">Add a line of work</td><td>' + money(0) + '</td></tr>') + '</tbody></table>' +
        '<table class="ip-sum"><tbody>' +
          '<tr><td>Subtotal</td><td>' + money(t.sub) + '</td></tr>' +
          (t.discount ? '<tr><td>Discount' + (/%$/.test(String(s.disc).trim()) ? ' ' + esc(String(s.disc).trim()) : '') + '</td><td>−' + money(t.discount) + '</td></tr>' : '') +
          taxRows +
          (t.paid ? '<tr class="ip-sub2"><td>Total</td><td>' + money(t.total) + '</td></tr><tr><td>Paid</td><td>−' + money(t.paid) + '</td></tr>' : '') +
          '<tr class="ip-total"><td>' + (t.paid ? (paidUp ? 'Balance' : 'Balance due') : 'Total due') + '</td><td>' + money(t.paid ? Math.max(0, t.balance) : t.total) + '</td></tr>' +
        '</tbody></table>' +
        (!paidUp && (s.etr || s.other) ? '<div class="ip-pay"><span>How to pay</span>' +
          (s.etr ? '<b>Interac e-Transfer to ' + esc(s.etr) + '</b><em>Put invoice #' + (esc(s.no) || '1') + ' in the message.</em>' : '') +
          (s.other ? '<b class="ip-pay-other">' + esc(s.other) + '</b>' : '') + '</div>' : '') +
        (s.note ? '<p class="ip-note">' + esc(s.note) + '</p>' : '');
      var jt = $('iv-jump-t'); if (jt) jt.textContent = money(t.paid ? Math.max(0, t.balance) : t.total);
      handOff(s, t);
      document.title = (s.no ? 'Invoice ' + s.no + (s.cust ? ' — ' + s.cust : '') + ' | ' : '') + 'Free invoice maker | CrewDocket';
      save(s);
    }

    apply(load() || {});
    if (!$('iv-date').value) $('iv-date').value = today();

    $('iv-add').addEventListener('click', function () { var r = lineRow({ qty: '1' }); r.querySelector('input').focus(); render(); });
    // Feed the shared profile only from what the person actually typed (not the example).
    var GUESS = [[/eavestrough|gutter|downspout/i, 'gutters'], [/pressure|power ?wash|soft ?wash|deck|driveway/i, 'pressure-washing'], [/window|screen|track|skylight/i, 'window-cleaning'],
      [/lawn|mow|landscap|hedge|aerat|leaf|leaves|yard/i, 'landscaping'], [/snow|plow|plough|salt/i, 'snow-removal'], [/light|christmas|holiday/i, 'holiday-lighting'],
      [/paint|stain/i, 'painting'], [/pool|spa|hot tub/i, 'pools'], [/maintenance|repair|handyman/i, 'property-maintenance']];
    function guessTrade(lines) {
      var text = lines.map(function (l) { return l.desc; }).join(' ');
      for (var i = 0; i < GUESS.length; i++) if (GUESS[i][0].test(text)) return GUESS[i][1];
      return '';
    }
    form.addEventListener('input', function (e) {
      if (!window.CDProfile) return;
      if (e.target.id === 'iv-biz') window.CDProfile.set({ biz: e.target.value });
      if (e.target.getAttribute('data-k') === 'desc') { var g = guessTrade(readLines()); if (g) window.CDProfile.set({ trade: g }); }
    });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    $('iv-logo-in').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      if (f.size > 1.5e6) { alert('That logo is over 1.5 MB. Try a smaller image.'); this.value = ''; return; }
      var rd = new FileReader();
      rd.onload = function () { logo = String(rd.result); render(); };
      rd.readAsDataURL(f);
      this.value = '';
    });
    $('iv-logo-x').addEventListener('click', function () { logo = ''; render(); });
    $('iv-print').addEventListener('click', function () { if (window.CDTrack) window.CDTrack('tool_print'); window.print(); });
    // Hand the invoice to /files, which saves it into their free account.
    $('iv-save').addEventListener('click', function () {
      if (window.CDTrack) window.CDTrack('save_files');
      var s = state(), t = totals(s.lines.filter(function (l) { return l.desc || l.price; }), parts(), { discount: s.disc, paid: s.paid });
      if (!t) return;
      var lines = s.lines.filter(function (l) { return l.desc || l.price; }).map(function (l) { return { desc: l.desc, qty: num(l.qty) || 1, price: num(l.price) }; });
      if (t.discount) lines.push({ desc: 'Discount', qty: 1, price: -t.discount });
      var item = { kind: 'invoice', at: Date.now(), data: {
        customer: s.cust, address: s['cust-addr'], phone: s['cust-phone'], email: s['cust-email'], number: s.no, date: s.date,
        note: [s.note, t.paid ? 'Paid so far: ' + money(t.paid) + '.' : ''].filter(Boolean).join(' '),
        lines: lines, tax: t.tax, paid: t.paid
      } };
      try {
        var list = JSON.parse(localStorage.getItem('cd-files-pending') || '[]');
        list = (Array.isArray(list) ? list : []).filter(function (x) { return Date.now() - (x.at || 0) < 864e5; }).slice(-9);
        list.push(item);
        localStorage.setItem('cd-files-pending', JSON.stringify(list));
      } catch (e) { alert('Your browser blocked saving. Try again outside private browsing.'); return; }
      location.href = '/files';
    });
    // "Type it like you'd text it": the described job becomes the customer, the lines and the totals.
    if (window.CDSayIt) window.CDSayIt({
      el: $('iv-sayit'), tool: 'invoice',
      example: 'did rosalie mbeki at 12 bell hill, 24 windows in and out at 6.50, eaves 160, she paid 100 cash already',
      apply: function (f) {
        if (f.customer) $('iv-cust').value = f.customer;
        if (f.address) $('iv-cust-addr').value = f.address;
        if (f.phone) $('iv-cust-phone').value = f.phone;
        if (f.email) $('iv-cust-email').value = f.email;
        if (f.lines && f.lines.length) {
          linesBox.innerHTML = '';
          f.lines.forEach(function (l) { lineRow({ desc: l.desc, qty: String(l.qty), price: l.price ? String(l.price) : '' }); });
        }
        $('iv-disc').value = f.discount || '';
        $('iv-paid').value = f.paid ? String(f.paid) : '';
        if (f.note) $('iv-note').value = f.note;
        if (window.CDProfile && f.lines && f.lines.length) { var g = guessTrade(f.lines); if (g) window.CDProfile.set({ trade: g }); }
        render();
      }
    });
    $('iv-new').addEventListener('click', function () {
      var n = parseInt($('iv-no').value, 10);
      $('iv-no').value = isFinite(n) ? String(n + 1) : $('iv-no').value;
      ['cust', 'cust-addr', 'cust-phone', 'cust-email', 'disc', 'paid'].forEach(function (f) { $('iv-' + f).value = ''; });
      $('iv-date').value = today();
      linesBox.innerHTML = ''; lineRow({ qty: '1' });
      render();
      $('iv-cust').focus();
    });
    render();
    // On phones the preview sits under the form: the floating bar jumps to it and gets out of the way once it's on screen.
    var jump = $('iv-jump');
    if (jump && 'IntersectionObserver' in window) {
      var seen = { form: false, paper: false };
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { seen[e.target === paper ? 'paper' : 'form'] = e.isIntersecting; });
        jump.classList.toggle('away', !seen.form || seen.paper);
      }, { rootMargin: '0px 0px -25% 0px' });
      io.observe(form); io.observe(paper);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
