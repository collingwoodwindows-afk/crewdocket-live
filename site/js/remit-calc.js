// What to send the CRA for a quarter (/hst-gst-calculator): tax charged on
// sales, less tax paid on business costs (input tax credits). Regular method.
(function () {
  'use strict';
  var round = function (n) { return Math.round((n + Number.EPSILON) * 100) / 100; };
  var num = function (v) { var s = String(v == null ? '' : v).replace(/[$,\s]/g, ''); if (s === '') return 0; var n = Number(s); return isFinite(n) && n >= 0 ? n : NaN; };
  var money = function (n) { return Math.abs(n).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' }).replace('CA$', '$'); };

  function remit(sales, rate, charged, itc) {
    var coll = charged != null ? round(charged) : round(sales * rate);
    var net = round(coll - itc);
    return { collected: coll, itc: round(itc), net: net };
  }
  window.CDRemit = { remit: remit };

  function wire() {
    var form = document.getElementById('remit-calc'); if (!form) return;
    var $ = function (id) { return document.getElementById(id); };
    function render() {
      var o = $('rm-prov').options[$('rm-prov').selectedIndex];
      var parts = JSON.parse(o.getAttribute('data-parts') || '[]');
      var rate = parts.reduce(function (s, p) { return s + p.rate; }, 0);
      var sales = num($('rm-sales').value), itc = num($('rm-itc').value);
      var rawColl = String($('rm-coll').value).trim();
      var charged = rawColl === '' ? null : num(rawColl);
      if (!isFinite(sales) || !isFinite(itc) || (charged !== null && !isFinite(charged))) { $('rm-out').innerHTML = '<p class="calc-empty">Use numbers only.</p>'; return; }
      var r = remit(sales, rate, charged, itc);
      var names = parts.map(function (p) { return p.name; }).join(' + ');
      $('rm-out').innerHTML =
        '<div class="calc-line"><span>' + names + ' you charged' + (charged === null ? ' (' + (Math.round(rate * 100000) / 1000) + '% of sales)' : '') + '</span><b>' + money(r.collected) + '</b></div>' +
        '<div class="calc-line"><span>− Tax you paid on business costs</span><b>' + money(r.itc) + '</b></div>' +
        '<div class="calc-line calc-total"><span>' + (r.net >= 0 ? 'Send for the quarter' : 'Coming back to you') + '</span><b>' + money(r.net) + '</b></div>' +
        (o.value === 'QC' ? '<p class="calc-empty">In Quebec the GST goes to the CRA and the QST to Revenu Québec; they&rsquo;re shown together here.</p>' : '') +
        (r.net > 0 && sales > 0 ? '<p class="calc-empty">That&rsquo;s about ' + money(r.net / 13) + ' a week to set aside over a 13-week quarter.</p>' : '');
    }
    form.addEventListener('input', render);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
