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
    form.addEventListener('submit', function (e) { e.preventDefault(); render(); });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
