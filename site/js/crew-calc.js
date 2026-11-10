// The crew pay calculator (/crew-pay-calculator): settle up with a crew member.
// earned (share of jobs, hourly or by the day) + extras + what they paid for you
// − cash they collected from customers − what you've already paid them = what you owe.
(function () {
  'use strict';
  var round = function (n) { return Math.round((n + Number.EPSILON) * 100) / 100; };
  var num = function (v) { var s = String(v == null ? '' : v).replace(/[$,%\s]/g, ''); if (s === '') return 0; var n = Number(s); return isFinite(n) ? n : NaN; };

  function calc(i) {
    var mode = i.mode || 'share';
    var jobs = num(i.jobs), share = num(i.share) / 100, hours = num(i.hours), rate = num(i.rate), days = num(i.days), dayRate = num(i.dayRate);
    var extras = num(i.extras), paidFor = num(i.paidFor), cash = num(i.cash), paid = num(i.paid);
    var all = [jobs, share, hours, rate, days, dayRate, extras, paidFor, cash, paid];
    if (all.some(function (n) { return !isFinite(n) || n < 0; })) return null;
    var earned = mode === 'hourly' ? hours * rate : mode === 'day' ? days * dayRate : jobs * share;
    if (mode === 'share' && share > 1) return null;
    earned = round(earned);
    var owed = round(earned + extras + paidFor - cash - paid);
    return { earned: earned, extras: round(extras), paidFor: round(paidFor), cash: round(cash), paid: round(paid), owed: owed };
  }

  var api = { calc: calc };
  if (typeof window !== 'undefined') window.CDCrew = api;
  if (typeof document === 'undefined') return;

  var money = function (n) { return Math.abs(n).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' }).replace('CA$', '$'); };

  function wire() {
    var form = document.getElementById('crew-calc');
    if (!form) return;
    var out = document.getElementById('cc-out');
    var val = function (id) { return document.getElementById(id).value; };
    var groups = form.querySelectorAll('[data-mode]');
    function mode() { var r = form.querySelector('input[name="cc-mode"]:checked'); return r ? r.value : 'share'; }
    function render() {
      var m = mode();
      for (var g = 0; g < groups.length; g++) groups[g].hidden = groups[g].getAttribute('data-mode') !== m;
      var r = calc({ mode: m, jobs: val('cc-jobs'), share: val('cc-share'), hours: val('cc-hours'), rate: val('cc-rate'), days: val('cc-days'), dayRate: val('cc-dayrate'),
        extras: val('cc-extras'), paidFor: val('cc-paidfor'), cash: val('cc-cash'), paid: val('cc-paid') });
      if (!r) { out.innerHTML = '<p class="calc-empty">Use numbers only, and a share of 100% or less.</p>'; return; }
      var who = r.owed > 0 ? 'You owe them' : r.owed < 0 ? 'They owe you' : 'All square';
      out.innerHTML = [
        '<div class="calc-line"><span>Earned for the work</span><b>' + money(r.earned) + '</b></div>',
        '<div class="calc-line"><span>+ Gas, bonuses, extras</span><b>' + money(r.extras) + '</b></div>',
        '<div class="calc-line"><span>+ What they paid for you</span><b>' + money(r.paidFor) + '</b></div>',
        '<div class="calc-line"><span>− Cash they collected from customers</span><b>' + money(r.cash) + '</b></div>',
        '<div class="calc-line"><span>− What you’ve already paid them</span><b>' + money(r.paid) + '</b></div>',
        '<div class="calc-line calc-total"><span>' + who + '</span><b>' + (r.owed === 0 ? '$0.00' : money(r.owed)) + '</b></div>'
      ].join('');
    }
    // The payday sheet: each person settled, kept on this device, printable.
    var SHEET = 'cd-crewpay-sheet';
    var readSheet = function () { try { var v = JSON.parse(localStorage.getItem(SHEET) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
    var writeSheet = function (rows) { try { localStorage.setItem(SHEET, JSON.stringify(rows)); } catch (e) { /* not remembered */ } };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    function how(m) {
      if (m === 'hourly') return val('cc-hours') + ' h × ' + money(Number(String(val('cc-rate')).replace(/[$,\s]/g, '')) || 0);
      if (m === 'day') return val('cc-days') + ' days × ' + money(Number(String(val('cc-dayrate')).replace(/[$,\s]/g, '')) || 0);
      return val('cc-share') + '% of ' + money(Number(String(val('cc-jobs')).replace(/[$,\s]/g, '')) || 0);
    }
    function renderSheet() {
      var rows = readSheet(), box = document.getElementById('cc-sheet');
      box.hidden = !rows.length;
      if (!rows.length) return;
      var out = rows.reduce(function (s, r) { return s + (r.owed > 0 ? r.owed : 0); }, 0);
      var back = rows.reduce(function (s, r) { return s + (r.owed < 0 ? -r.owed : 0); }, 0);
      document.getElementById('cc-paper').innerHTML =
        '<table class="ip-lines"><thead><tr><th>Who</th><th>Owed</th></tr></thead><tbody>' + rows.map(function (r, i) {
          return '<tr><td><b>' + esc(r.name) + '</b><span>' + esc(r.how) + ' · earned ' + money(r.earned) + (r.cash ? ' · held ' + money(r.cash) + ' cash' : '') + (r.paid ? ' · paid ' + money(r.paid) : '') + '</span></td>' +
            '<td>' + (r.owed < 0 ? 'owes you ' : '') + money(r.owed) + ' <button type="button" class="cc-x" data-del="' + i + '" aria-label="Remove ' + esc(r.name) + '">×</button></td></tr>';
        }).join('') + '</tbody></table>' +
        '<table class="ip-sum"><tbody><tr class="ip-total"><td>You pay out</td><td>' + money(out) + '</td></tr>' + (back ? '<tr><td>Owed back to you</td><td>' + money(back) + '</td></tr>' : '') + '</tbody></table>';
    }
    document.getElementById('cc-add').addEventListener('click', function () {
      var m = mode();
      var r = calc({ mode: m, jobs: val('cc-jobs'), share: val('cc-share'), hours: val('cc-hours'), rate: val('cc-rate'), days: val('cc-days'), dayRate: val('cc-dayrate'),
        extras: val('cc-extras'), paidFor: val('cc-paidfor'), cash: val('cc-cash'), paid: val('cc-paid') });
      var nameEl = document.getElementById('cc-name');
      if (!r) return;
      var name = String(nameEl.value || '').trim() || 'Crew member ' + (readSheet().length + 1);
      var rows = readSheet().filter(function (x) { return x.name.toLowerCase() !== name.toLowerCase(); });
      rows.push({ name: name.slice(0, 40), how: how(m), earned: r.earned, cash: r.cash, paid: r.paid, owed: r.owed });
      writeSheet(rows); renderSheet();
      nameEl.value = ''; nameEl.focus();
    });
    document.getElementById('cc-paper').addEventListener('click', function (e) {
      var b = e.target.closest('[data-del]'); if (!b) return;
      var rows = readSheet(); rows.splice(Number(b.getAttribute('data-del')), 1); writeSheet(rows); renderSheet();
    });
    document.getElementById('cc-clear').addEventListener('click', function () { writeSheet([]); renderSheet(); });
    document.getElementById('cc-print').addEventListener('click', function () { window.print(); });
    renderSheet();
    form.addEventListener('submit', function (e) { e.preventDefault(); render(); });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
