// Help centre (/help): filter the guides as you type. Matches title and summary,
// hides groups with nothing left, and says so when nothing matches.
(function () {
  'use strict';
  var input = document.getElementById('help-q');
  if (!input) return;
  var groups = [].slice.call(document.querySelectorAll('.help-group'));
  var empty = document.getElementById('help-none');
  var count = document.getElementById('help-count');
  var norm = function (s) { return s.toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim(); };
  var cards = [];
  groups.forEach(function (g) {
    [].forEach.call(g.querySelectorAll('.help-cards > li'), function (li) { cards.push({ li: li, g: g, t: norm(li.textContent + ' ' + (li.getAttribute('data-k') || '')) }); });
  });
  function run() {
    var words = norm(input.value).split(' ').filter(Boolean), shown = 0;
    cards.forEach(function (c) {
      var hit = words.every(function (w) { return c.t.indexOf(w) !== -1; });
      c.li.hidden = !hit; if (hit) shown++;
    });
    groups.forEach(function (g) { g.hidden = !g.querySelector('.help-cards > li:not([hidden])'); });
    empty.hidden = shown !== 0;
    count.textContent = words.length ? shown + (shown === 1 ? ' guide' : ' guides') : '';
  }
  input.addEventListener('input', run);
  input.addEventListener('keydown', function (e) { if (e.key === 'Escape') { input.value = ''; run(); } });
})();
