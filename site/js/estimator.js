// Price a house (/price-a-house): count what's there, put in your rates, get
// Good / Better / Best, and send all three to the quote maker. Rates and counts
// are remembered on this device. The rates it starts with are examples only.
(function () {
  'use strict';
  var KEY = 'cd-estimator-v1';
  var COUNT_URL = 'https://us-central1-crewdocket.cloudfunctions.net/houseCount';
  var round = function (n) { return Math.round((n + Number.EPSILON) * 100) / 100; };
  var num = function (v) { var s = String(v == null ? '' : v).replace(/[$,\s]/g, ''); if (s === '') return 0; var n = Number(s); return isFinite(n) && n >= 0 ? n : NaN; };
  var money = function (n) { return (Number(n) || 0).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' }).replace('CA$', '$'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (id) { return document.getElementById(id); };

  // Each trade: what you count, your rates (example values), and how the three
  // packages are built from them. price(c, r) returns { good, better, best } with
  // a list of what's in each, so the quote reads the way the job is done.
  var TRADES = {
    windows: {
      label: 'Window cleaning', service: 'windows',
      counts: [
        ['w1', 'Windows, ground floor', 14], ['w2', 'Windows, second floor', 10], ['w3', 'Windows, third floor or ladder work', 0],
        ['big', 'Large or picture windows', 2], ['sky', 'Skylights', 0], ['scr', 'Screens', 18]
      ],
      rates: [
        ['out', 'Outside, per window', 4.5], ['in', 'Inside, per window', 3.5], ['up2', 'Extra per second-floor window', 1.5],
        ['up3', 'Extra per third-floor window', 3], ['bigx', 'Extra per large window', 4], ['skyr', 'Per skylight', 8],
        ['scrr', 'Per screen', 2], ['trk', 'Tracks, per window', 2], ['min', 'Minimum visit', 150]
      ],
      price: function (c, r) {
        var wins = c.w1 + c.w2 + c.w3 + c.big;
        var height = c.w2 * r.up2 + c.w3 * r.up3 + c.big * r.bigx;
        var outside = wins * r.out + height + c.sky * r.skyr;
        var inside = wins * r.in;
        return {
          good: { name: 'Outside', amount: outside, inc: ['All ' + wins + ' windows, outside', 'Frames and sills wiped'].concat(c.sky ? [c.sky + ' skylight' + (c.sky === 1 ? '' : 's')] : []) },
          better: { name: 'Inside and out', amount: outside + inside, inc: ['All ' + wins + ' windows, both sides', 'Frames and sills wiped'].concat(c.sky ? ['Skylights'] : []) },
          best: { name: 'The works', amount: outside + inside + c.scr * r.scrr + wins * r.trk, inc: ['All ' + wins + ' windows, both sides', (c.scr || 'All') + ' screens washed', 'Tracks vacuumed and wiped'].concat(c.sky ? ['Skylights'] : []) },
          min: r.min
        };
      }
    },
    gutters: {
      label: 'Gutters & eavestroughs', service: 'eavestroughs',
      counts: [['ft', 'Feet of eavestrough', 160], ['st', 'Storeys (1, 2 or 3)', 2], ['ds', 'Downspouts', 4]],
      rates: [
        ['f1', 'Per foot, one storey', 1], ['f2', 'Per foot, two storeys', 1.5], ['f3', 'Per foot, three storeys', 2.25],
        ['dsr', 'Per downspout flushed', 10], ['roof', 'Roof debris, per foot of edge', 0.5], ['min', 'Minimum visit', 120]
      ],
      price: function (c, r) {
        var st = Math.round(c.st) >= 3 ? 3 : Math.round(c.st) === 2 ? 2 : 1;
        var clean = c.ft * (st === 3 ? r.f3 : st === 2 ? r.f2 : r.f1);
        var flush = c.ds * r.dsr;
        return {
          good: { name: 'Eavestroughs cleaned', amount: clean, inc: [c.ft + ' ft cleaned out by hand', 'Debris bagged and removed'] },
          better: { name: 'Cleaned and flushed', amount: clean + flush, inc: [c.ft + ' ft cleaned out', c.ds + ' downspout' + (c.ds === 1 ? '' : 's') + ' flushed and checked', 'Debris removed'] },
          best: { name: 'Roof to ground', amount: clean + flush + c.ft * r.roof, inc: [c.ft + ' ft cleaned and flushed', 'Roof edge cleared of debris', 'Before-and-after photos'] },
          min: r.min
        };
      }
    },
    washing: {
      label: 'Pressure washing', service: 'pressure washing',
      counts: [['drive', 'Driveway, sq ft', 600], ['walk', 'Walkways and steps, sq ft', 120], ['deck', 'Deck, sq ft', 250], ['side', 'Siding, sq ft', 0]],
      rates: [
        ['conc', 'Concrete or pavers, per sq ft', 0.2], ['deckr', 'Deck, per sq ft', 0.4], ['sider', 'Siding soft wash, per sq ft', 0.25],
        ['seal', 'Sealing, per sq ft', 0.3], ['min', 'Minimum visit', 200]
      ],
      price: function (c, r) {
        var flat = (c.drive + c.walk) * r.conc;
        var all = flat + c.deck * r.deckr + c.side * r.sider;
        var sealable = c.drive + c.walk + c.deck;
        return {
          good: { name: 'Driveway and walks', amount: flat, inc: [(c.drive + c.walk) + ' sq ft of concrete washed', 'Edges and steps done'] },
          better: { name: 'Everything washed', amount: all, inc: ['Driveway and walks'].concat(c.deck ? ['Deck washed'] : [], c.side ? ['Siding soft-washed'] : []) },
          best: { name: 'Washed and sealed', amount: all + sealable * r.seal, inc: ['Everything washed', sealable + ' sq ft sealed to keep it clean longer'] },
          min: r.min
        };
      }
    }
  };
  window.CDEstimate = { TRADES: TRADES };
  if (typeof document === 'undefined') return;

  function wire() {
    var form = $('es-form'); if (!form) return;
    var saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }
    var trade = TRADES[saved.trade] ? saved.trade : 'windows';
    var profileTrade = window.CDProfile && window.CDProfile.get().trade;
    if (!saved.trade && profileTrade === 'gutters') trade = 'gutters';
    if (!saved.trade && profileTrade === 'pressure-washing') trade = 'washing';

    function field(prefix, row, val) {
      return '<div class="calc-field"><label for="es-' + prefix + '-' + row[0] + '">' + esc(row[1]) + '</label><input id="es-' + prefix + '-' + row[0] + '" type="text" inputmode="decimal" autocomplete="off" data-' + prefix + '="' + row[0] + '" value="' + esc(val) + '"></div>';
    }
    function build() {
      var T = TRADES[trade], mine = (saved.by && saved.by[trade]) || {};
      [].forEach.call(document.querySelectorAll('[data-trade-tab]'), function (b) { var on = b.getAttribute('data-trade-tab') === trade; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      $('es-counts').innerHTML = T.counts.map(function (r) { return field('c', r, mine.c && mine.c[r[0]] != null ? mine.c[r[0]] : r[2]); }).join('');
      $('es-rates').innerHTML = T.rates.map(function (r) { return field('r', r, mine.r && mine.r[r[0]] != null ? mine.r[r[0]] : r[2]); }).join('');
      $('es-photo').hidden = trade !== 'windows' || !photoOn;
      render();
    }
    function read(attr) {
      var out = {}, bad = false;
      [].forEach.call(form.querySelectorAll('[data-' + attr + ']'), function (i) { var v = num(i.value); if (!isFinite(v)) bad = true; out[i.getAttribute('data-' + attr)] = v; });
      return bad ? null : out;
    }
    function keep(c, r) {
      saved.trade = trade; saved.by = saved.by || {};
      var raw = function (attr) { var o = {}; [].forEach.call(form.querySelectorAll('[data-' + attr + ']'), function (i) { o[i.getAttribute('data-' + attr)] = i.value; }); return o; };
      saved.by[trade] = { c: raw('c'), r: raw('r') };
      saved.addr = $('es-addr').value; saved.cust = $('es-cust').value;
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* not remembered */ }
    }
    // The photo card shows only when the server says counting is on.
    var photoOn = false;
    try { photoOn = sessionStorage.getItem('cd-photo-on') === '1'; } catch (e) { photoOn = false; }
    fetch(COUNT_URL).then(function (r) { return r.json(); }).then(function (j) {
      photoOn = !!(j && j.on);
      try { sessionStorage.setItem('cd-photo-on', photoOn ? '1' : '0'); } catch (e) { /* fine */ }
      $('es-photo').hidden = trade !== 'windows' || !photoOn;
    }).catch(function () { photoOn = false; $('es-photo').hidden = true; });
    var current = null;
    function render() {
      var c = read('c'), r = read('r');
      keep();
      if (!c || !r) { $('es-out').innerHTML = '<p class="inv-bad">Use numbers only.</p>'; current = null; return; }
      var p = TRADES[trade].price(c, r);
      var pk = ['good', 'better', 'best'].map(function (k, i) {
        var raw = round(p[k].amount), amt = Math.max(raw, p.min);
        return { key: k, tier: ['Good', 'Better', 'Best'][i], name: p[k].name, amount: round(amt), lifted: amt > raw, inc: p[k].inc };
      });
      current = pk;
      $('es-out').innerHTML = pk.map(function (k, i) {
        return '<div class="es-pkg' + (i === 1 ? ' es-mid' : '') + '"><span class="qm-tier">' + k.tier + '</span><b>' + esc(k.name) + '</b><i>' + money(k.amount) + '</i>' +
          (k.lifted ? '<em>Your minimum visit</em>' : '') + '<ul>' + k.inc.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul></div>';
      }).join('');
      $('es-note').textContent = 'Before tax. ' + (pk[0].amount === pk[2].amount ? 'Add counts to see the packages spread out.' : 'Most people pick the middle one, so make it the one you want to sell.');
    }

    $('es-cust').value = saved.cust || ''; $('es-addr').value = saved.addr || '';
    [].forEach.call(document.querySelectorAll('[data-trade-tab]'), function (b) {
      b.addEventListener('click', function () { trade = b.getAttribute('data-trade-tab'); build(); });
    });
    form.addEventListener('input', render);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    $('es-reset').addEventListener('click', function () {
      if (saved.by) delete saved.by[trade];
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* fine */ }
      build();
    });
    // All three packages into the quote maker, keeping its business details.
    $('es-quote').addEventListener('click', function () {
      if (window.CDTrack) window.CDTrack('estimate_quote');
      if (!current) return;
      var QKEY = 'cd-quote-maker-v1', cur = {};
      try { cur = JSON.parse(localStorage.getItem(QKEY) || '{}') || {}; } catch (e) { cur = {}; }
      var next = Object.assign({}, cur, {
        cust: $('es-cust').value || cur.cust || '', 'cust-addr': $('es-addr').value || '',
        pkgs: current.map(function (k) { return { name: k.name, price: String(k.amount), inc: k.inc.join('\n') }; }),
        extras: cur.extras && cur.extras.length ? cur.extras : [], pick: 1
      });
      try { localStorage.setItem(QKEY, JSON.stringify(next)); } catch (e) { alert('Your browser blocked that. Try again outside private browsing.'); return; }
      location.href = '/quote-maker';
    });
    build();
    wirePhotos(function (totals) {
      // Fill the window counts from the photos; screens can't be seen reliably, so they stay as they are.
      var map = { w1: totals.ground, w2: totals.second, w3: totals.third, big: totals.large, sky: totals.skylights };
      Object.keys(map).forEach(function (k) { var el = $('es-c-' + k); if (el) el.value = String(map[k]); });
      render();
    });
  }

  // ─── Count from photos ───────────────────────────────────────────────────
  var MAX_PHOTOS = 4, LONG_EDGE = 1568;
  var MESSAGES = {
    'your-limit': 'That’s the limit for today from this connection. Count by hand below, or try again tomorrow.',
    'busy-today': 'Photo counting has hit its limit for today. Count by hand below, or try again tomorrow.',
    'busy': 'It’s busy right now. Give it a minute and try again.',
    'off': 'Photo counting is switched off at the moment. Count by hand below.',
    'bad-photo': 'One of those photos couldn’t be used. Try a different one.',
    'too-many-photos': 'Four photos at most.',
    'declined': 'Those photos couldn’t be counted. Try photos of the outside of the house.',
    'failed': 'That didn’t work. Try again, or count by hand below.'
  };
  /** Shrink to a JPEG no longer than LONG_EDGE. Drawing to a canvas also drops the photo's location data. */
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, LONG_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
        var w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        var data = c.toDataURL('image/jpeg', 0.82);
        resolve({ dataUrl: data, b64: data.slice(data.indexOf(',') + 1) });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
      img.src = url;
    });
  }
  function wirePhotos(onCounts) {
    var input = $('es-photo-in'); if (!input) return;
    var photos = [], busy = false;
    var thumbs = $('es-thumbs'), go = $('es-photo-go'), status = $('es-photo-status'), result = $('es-photo-result');
    function say(msg) { status.textContent = msg || ''; status.hidden = !msg; }
    function draw() {
      thumbs.innerHTML = photos.map(function (p, i) {
        return '<li><img alt="Photo ' + (i + 1) + '" src="' + p.dataUrl + '"><button type="button" data-rm="' + i + '" aria-label="Remove photo ' + (i + 1) + '">×</button></li>';
      }).join('');
      go.hidden = !photos.length;
      $('es-photo-add').textContent = photos.length ? (photos.length >= MAX_PHOTOS ? 'Four added' : 'Add another') : 'Add photos';
      $('es-photo-add').classList.toggle('is-off', photos.length >= MAX_PHOTOS);
    }
    input.addEventListener('change', function () {
      var files = [].slice.call(input.files || []).slice(0, MAX_PHOTOS - photos.length);
      input.value = '';
      if (!files.length) return;
      say('Getting the photos ready…');
      Promise.all(files.map(function (f) { return shrink(f).catch(function () { return null; }); })).then(function (list) {
        var ok = list.filter(Boolean);
        photos = photos.concat(ok).slice(0, MAX_PHOTOS);
        say(ok.length < list.length ? 'One of those couldn’t be read as a photo.' : '');
        result.hidden = true; draw();
      });
    });
    thumbs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rm]'); if (!b || busy) return;
      photos.splice(Number(b.getAttribute('data-rm')), 1); result.hidden = true; say(''); draw();
    });
    go.addEventListener('click', function () {
      if (busy || !photos.length) return;
      busy = true; go.disabled = true; go.textContent = 'Counting…';
      say('Looking at ' + (photos.length === 1 ? 'the photo' : 'each photo') + '. This takes about 20 seconds.');
      result.hidden = true;
      fetch(COUNT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ images: photos.map(function (p) { return { media_type: 'image/jpeg', data: p.b64 }; }) }) })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'failed' }; }); })
        .catch(function () { return { ok: false, error: 'failed' }; })
        .then(function (j) {
          busy = false; go.disabled = false; go.textContent = 'Count again';
          if (!j || !j.ok) { say(MESSAGES[j && j.error] || MESSAGES.failed); return; }
          if (!j.usable) { say('No house could be made out in ' + (photos.length === 1 ? 'that photo' : 'those photos') + '. Try again from further back, in daylight.'); return; }
          say('');
          var t = j.totals;
          var parts = [[t.ground, 'ground floor'], [t.second, 'second floor'], [t.third, 'third floor or dormer'], [t.large, 'large'], [t.skylights, 'skylight']]
            .filter(function (x) { return x[0] > 0; }).map(function (x) { return x[0] + ' ' + x[1]; });
          result.innerHTML = '<b>' + t.windows + ' window' + (t.windows === 1 ? '' : 's') + ' counted' + (t.skylights ? ', plus ' + t.skylights + ' skylight' + (t.skylights === 1 ? '' : 's') : '') + '.</b>' +
            (parts.length ? '<span>' + esc(parts.join(' · ')) + '</span>' : '') +
            (j.photos.length > 1 ? '<ol>' + j.photos.map(function (p) { var what = p.shows ? p.shows.charAt(0).toUpperCase() + p.shows.slice(1) : 'Photo'; return '<li>' + esc(p.usable ? what + ': ' + (p.ground + p.second + p.third + p.large) : what + ': couldn’t be counted') + '</li>'; }).join('') + '</ol>' : '') +
            (j.notes && j.notes.length ? '<ul>' + j.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : '') +
            '<em>The counts below are filled in. Check them against the house, and add screens yourself.</em>';
          result.hidden = false;
          onCounts(t);
          if (window.CDTrack) window.CDTrack('photo_count');
        });
    });
    draw();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
