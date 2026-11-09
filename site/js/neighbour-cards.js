// Neighbour cards (/neighbour-cards): print four leave-behind cards on a letter
// sheet for the street you're working on. QR codes come from js/vendor/qrcode.js
// (MIT, Kazuhiko Arase) and are drawn as one SVG path so they print crisp.
(function () {
  'use strict';
  var KEY = 'cd-neighbour-cards-v1';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FIELDS = ['biz', 'service', 'head', 'offer', 'phone', 'link', 'web', 'accent'];
  var HEADS = {
    neighbour: function (s) { return 'We just did your neighbour&rsquo;s ' + (esc(s) || 'windows') + '.'; },
    street: function () { return 'We&rsquo;re on your street this week.'; },
    season: function (s) { return 'Time for your ' + (esc(s) || 'windows') + '?'; }
  };

  function qrSvg(text) {
    if (!text || typeof window.qrcode !== 'function') return '';
    var q;
    try { q = window.qrcode(0, 'M'); q.addData(text); q.make(); } catch (e) { return ''; }
    var n = q.getModuleCount(), d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
    return '<svg class="nc-qr" viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" role="img" aria-label="QR code for ' + esc(text) + '" shape-rendering="crispEdges"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + d + '" fill="#111216"/></svg>';
  }
  function cleanLink(v) {
    v = String(v || '').trim();
    if (!v) return '';
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    return v;
  }

  function wire() {
    var form = $('nc-form'); if (!form) return;
    var card = $('nc-card'), sheet = $('nc-sheet');
    function state() { var s = {}; FIELDS.forEach(function (f) { var el = $('nc-' + f); s[f] = el.type === 'radio' ? '' : el.value; }); s.headKind = (form.querySelector('input[name="nc-headkind"]:checked') || {}).value || 'neighbour'; return s; }
    function apply(s) {
      FIELDS.forEach(function (f) { if (s[f] != null && $('nc-' + f)) $('nc-' + f).value = s[f]; });
      if (s.headKind) { var r = form.querySelector('input[name="nc-headkind"][value="' + s.headKind + '"]'); if (r) r.checked = true; }
    }
    function render() {
      var s = state();
      var head = s.headKind === 'custom' ? (esc(s.head) || 'Your headline') : HEADS[s.headKind](s.service);
      $('nc-head-row').hidden = s.headKind !== 'custom';
      var link = cleanLink(s.link);
      var qr = qrSvg(link);
      var accent = /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : '#2563eb';
      var html =
        '<div class="nc-top"><b>' + (esc(s.biz) || 'Your business') + '</b>' + (s.service ? '<span>' + esc(s.service) + '</span>' : '') + '</div>' +
        '<h2 class="nc-h">' + head + '</h2>' +
        (s.offer ? '<p class="nc-offer">' + esc(s.offer) + '</p>' : '') +
        '<div class="nc-foot">' +
          (qr ? '<div class="nc-qrbox">' + qr + '<span>Scan for a price</span></div>' : '') +
          '<div class="nc-contact">' + (s.phone ? '<span>Call or text</span><b>' + esc(s.phone) + '</b>' : '') + (s.web ? '<em>' + esc(s.web) + '</em>' : '') + '</div>' +
        '</div>';
      card.style.setProperty('--nc-accent', accent);
      card.innerHTML = html;
      sheet.style.setProperty('--nc-accent', accent);
      sheet.innerHTML = [0, 1, 2, 3].map(function () { return '<div class="nc-card">' + html + '</div>'; }).join('');
      $('nc-qr-tip').hidden = !!link;
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* not remembered */ }
    }
    var saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* none */ }
    if (saved) apply(saved);
    else if (window.CDProfile && window.CDProfile.get().biz) $('nc-biz').value = window.CDProfile.get().biz;
    form.addEventListener('input', function (e) { if (e.target.id === 'nc-biz' && window.CDProfile) window.CDProfile.set({ biz: e.target.value }); render(); });
    form.addEventListener('change', render);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    [].forEach.call(document.querySelectorAll('[data-accent]'), function (b) {
      b.addEventListener('click', function () { $('nc-accent').value = b.getAttribute('data-accent'); render(); });
    });
    $('nc-print').addEventListener('click', function () { window.print(); });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
