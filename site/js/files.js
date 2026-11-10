// Your files (/files): the free filing cabinet. Signs in with the same account
// as the app (Firebase Auth), and reads and writes the SAME records the app
// uses (orgs/{org}/clients, quotes, invoices), in the app's own shapes, so the
// day someone pays, everything they filed is already in the full app.
//
// Free tools hand documents over through localStorage ('cd-files-pending');
// this page saves them once someone is signed in.
//
// Test hooks, localhost only: ?emu=1 points auth at the Auth emulator
// (127.0.0.1:9099); ?mem=1 swaps the database for an in-memory one.
(function () {
  'use strict';
  var FB = window.CDFB;
  var CONFIG = {
    apiKey: 'AIzaSyAP5MOko5gJ6PDtPa0vkj8JBJqvJlHSpvk',
    authDomain: 'crewdocket.firebaseapp.com',
    projectId: 'crewdocket',
    appId: '1:200178989458:web:4639276f3542753b8be94b'
  };
  var FN_BASE = 'https://us-central1-crewdocket.cloudfunctions.net';
  var APP = 'https://app.crewdocket.com/';
  var PENDING = 'cd-files-pending';
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var q = new URLSearchParams(location.search);
  var EMU = local && q.get('emu') === '1';
  var MEM = local && q.get('mem') === '1';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var round = function (n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; };
  var money = function (n) { return (Number(n) || 0).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' }).replace('CA$', '$'); };
  var nowIso = function () { return new Date().toISOString(); };
  var today = function () { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  var prettyDate = function (iso) { if (!iso) return ''; var p = String(iso).slice(0, 10).split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? '' : d.toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' }); };
  var phoneKey = function (raw) { var n = String(raw || '').replace(/\D/g, ''); return !n ? '' : n.length === 10 ? '+1' + n : '+' + n; };

  // ─── Data: Firestore Lite, or memory for tests ───────────────────────────
  function firestoreStore(db) {
    return {
      list: function (org, col) { return FB.getDocs(FB.collection(db, 'orgs', org, col)).then(function (s) { var out = []; s.forEach(function (d) { out.push(d.data()); }); return out; }); },
      get: function (path) { return FB.getDoc(FB.doc(db, path)).then(function (s) { return s.exists() ? s.data() : null; }); },
      remove: function (path) { return FB.deleteDoc(FB.doc(db, path)); },
      commit: function (writes) {
        var b = FB.writeBatch(db);
        writes.forEach(function (w) { b.set(FB.doc(db, w[0]), w[1], { merge: !!w[2] }); });
        return b.commit();
      }
    };
  }
  function memoryStore() {
    var data = {};
    try { data = JSON.parse(sessionStorage.getItem('cd-mem') || '{}'); } catch (e) { data = {}; }
    window.__cdMem = data;
    var keep = function () { try { sessionStorage.setItem('cd-mem', JSON.stringify(data)); } catch (e) { /* test only */ } };
    return {
      list: function (org, col) { var pre = 'orgs/' + org + '/' + col + '/'; return Promise.resolve(Object.keys(data).filter(function (k) { return k.indexOf(pre) === 0 && k.slice(pre.length).indexOf('/') < 0; }).map(function (k) { return JSON.parse(JSON.stringify(data[k])); })); },
      get: function (path) { return Promise.resolve(data[path] ? JSON.parse(JSON.stringify(data[path])) : null); },
      remove: function (path) { delete data[path]; keep(); return Promise.resolve(); },
      commit: function (writes) { writes.forEach(function (w) { data[w[0]] = w[2] ? Object.assign({}, data[w[0]] || {}, w[1]) : w[1]; }); keep(); return Promise.resolve(); }
    };
  }

  // ─── Turning a free-tool document into the app's records ─────────────────
  function maxId(rows, field) { return rows.reduce(function (m, r) { var n = Number(r && r[field || 'id']); return isFinite(n) && n > m ? n : m; }, 0); }
  function nextId(rows, counters, key, field) { return Math.max(maxId(rows, field), Number(counters && counters[key]) || 0) + 1; }
  function findClient(clients, name) {
    var n = String(name || '').trim().toLowerCase();
    return n ? clients.filter(function (c) { return String(c.name || '').trim().toLowerCase() === n; })[0] || null : null;
  }
  function newClient(id, d, by) {
    var pk = phoneKey(d.phone);
    var c = {
      id: id, name: d.name, phone: d.phone || '', phoneE164: pk, email: d.email || '', address: d.address || '',
      service: d.service || '', type: 'one-time', soldBy: 'admin', notes: 'Added from ' + (d.source || 'a free tool') + ' on crewdocket.com.',
      total: 0, lastServiceDate: null, lastInvoiceNum: null, lastInvoicePayStatus: null, lastInvoicePayMethod: null, createdAt: nowIso()
    };
    if (pk) c._phone = pk;
    return c;
  }
  /** Writes for one handed-over document. Pure: given what's in the account now. */
  function planSave(org, item, have, by) {
    var writes = [], counters = Object.assign({}, have.counters || {});
    var d = item.data || {};
    var custName = String(d.customer || '').trim() || 'Customer';
    var client = findClient(have.clients, custName);
    if (!client) {
      client = newClient(nextId(have.clients, counters, 'clients'), { name: custName, address: d.address, phone: d.phone, email: d.email, service: d.service, source: item.kind === 'quote' ? 'the quote maker' : 'the invoice maker' }, by);
      writes.push(['orgs/' + org + '/clients/' + client.id, client]);
      counters.clients = Math.max(Number(counters.clients) || 0, client.id);
    }
    var lines = (d.lines || []).filter(function (l) { return l && (l.desc || l.price); }).map(function (l) {
      return { desc: String(l.desc || 'Work').slice(0, 200), price: round(l.price), qty: Number(l.qty) || 1 };
    });
    var sub = round(lines.reduce(function (s, l) { return s + round(l.price * l.qty); }, 0));
    var tax = round(Number(d.tax) || 0);
    var grand = round(sub + tax);
    var service = lines.length ? lines[0].desc : (d.service || 'Work');
    var at = nowIso();
    var paidSoFar = round(Number(d.paid) || 0);
    var paidInFull = paidSoFar > 0 && paidSoFar >= grand;
    if (item.kind === 'invoice') {
      var wanted = parseInt(d.number, 10);
      var taken = have.invoices.some(function (i) { return Number(i.num) === wanted || Number(i.id) === wanted; });
      var num = isFinite(wanted) && wanted > 0 && wanted < 1e7 && !taken ? wanted : nextId(have.invoices, counters, 'invoices', 'num');
      var inv = {
        id: num, num: num, clientId: client.id, jobId: null, date: d.date || today(), service: service,
        items: lines.map(function (l) { return { desc: l.desc, price: l.price, qty: l.qty }; }),
        total: sub, hst: tax, grand: grand,
        payStatus: paidInFull ? 'paid' : 'unpaid', payMethod: null, paid: paidInFull, paidAt: paidInFull ? at : null, cashCollector: null,
        autoCreated: false, billToName: custName, billToAddress: d.address || '', billToPhone: d.phone || '', billToEmail: d.email || '',
        notes: String(d.note || '').slice(0, 1000), shared: false, createdAt: at, createdBy: by, source: 'invoice-maker'
      };
      writes.push(['orgs/' + org + '/invoices/' + num, inv]);
      counters.invoices = Math.max(Number(counters.invoices) || 0, num);
      return { writes: writes.concat([['orgs/' + org + '/meta/counters', counters, true]]), label: 'Invoice #' + num + ' for ' + custName, kind: 'invoice', id: num };
    }
    var qid = nextId(have.quotes, counters, 'quotes', 'num');
    var quote = {
      num: qid, id: qid, clientId: client.id, clientName: custName, clientPhone: d.phone || '', clientEmail: d.email || '', clientAddress: d.address || '',
      contactName: custName, contactPhone: d.phone || '', contactEmail: d.email || '', contactAddress: d.address || '',
      service: service, title: d.title || service, lines: lines, includeHst: tax > 0, hstRate: sub ? round(tax / sub * 1e5) / 1e5 : 0,
      subtotal: sub, hst: tax, grand: grand, total: grand, totalOverride: null, depositPct: 0, deposit: 0, balance: grand,
      bulletsTitle: "What's included", bullets: (d.bullets || []).slice(0, 20).map(function (b) { return String(b).slice(0, 160); }),
      status: 'draft', date: today(), expires: d.expires || '', sentAt: null, acceptedAt: null,
      createdAt: at, updatedAt: at, createdBy: by, lastEditedBy: by, lastEditedAt: at, notes: String(d.note || '').slice(0, 1000), source: 'quote-maker'
    };
    writes.push(['orgs/' + org + '/quotes/' + qid, quote]);
    counters.quotes = Math.max(Number(counters.quotes) || 0, qid);
    return { writes: writes.concat([['orgs/' + org + '/meta/counters', counters, true]]), label: 'Quote #' + qid + ' for ' + custName, kind: 'quote', id: qid };
  }
  window.CDFiles = { planSave: planSave };

  function readPending() { try { var v = JSON.parse(localStorage.getItem(PENDING) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function clearPending() { try { localStorage.removeItem(PENDING); } catch (e) { /* nothing to clear */ } }

  // ─── The page ────────────────────────────────────────────────────────────
  function boot() {
    var root = $('files-app');
    if (!root || !FB) { if (root) root.innerHTML = '<p class="files-msg">Your files couldn&rsquo;t load. Refresh to try again.</p>'; return; }
    var app = FB.initializeApp(CONFIG);
    var auth = FB.getAuth(app);
    if (EMU) FB.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    var store = MEM ? memoryStore() : firestoreStore(FB.getFirestore(app));
    var state = { user: null, org: null, role: null, tab: 'invoices', search: '', data: null, open: null };
    var profile = (window.CDProfile && window.CDProfile.get()) || {};

    function show(view) { ['files-out', 'files-in', 'files-setup'].forEach(function (id) { $(id).hidden = id !== view; }); }
    function toast(msg) {
      var t = $('files-toast'); t.textContent = msg; t.hidden = false;
      clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 4200);
    }
    function err(el, msg) { var e = $(el); e.textContent = msg || ''; e.hidden = !msg; }
    function busy(btn, on) { if (!btn) return; btn.disabled = on; btn.setAttribute('aria-busy', on ? 'true' : 'false'); }
    var AUTH_ERRORS = {
      'auth/invalid-credential': 'That email and password don’t match an account.',
      'auth/wrong-password': 'That email and password don’t match an account.',
      'auth/user-not-found': 'No account with that email yet. Create one below.',
      'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
      'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
      'auth/unauthorized-domain': 'Google sign-in isn’t switched on for this page yet. Use your email for now.',
      'auth/network-request-failed': 'No connection. Check your signal and try again.',
      'email-taken': 'That email already has an account. Sign in instead.',
      'weak-password': 'Use at least 8 characters for the password.',
      'invalid-email': 'That email doesn’t look right.',
      'invalid-name': 'Put in your business name.',
      'invalid-owner-name': 'Put in your own name.',
      'rate-limit': 'Too many new accounts from here. Try again in an hour.'
    };
    var msgFor = function (code) { return Object.prototype.hasOwnProperty.call(AUTH_ERRORS, code) ? AUTH_ERRORS[code] : 'Something went wrong. Try again.'; };

    // Prefill sign-up from what the free tools remembered.
    if (profile.biz) $('fs-biz').value = profile.biz;
    var pending = readPending();
    if (pending.length) {
      $('files-pending-note').hidden = false;
      $('files-pending-note').textContent = pending.length === 1 ? 'Sign in or create your free account and your ' + (pending[0].kind === 'quote' ? 'quote' : 'invoice') + ' is saved straight into your files.' : 'Sign in or create your free account and your ' + pending.length + ' documents are saved straight into your files.';
    }

    $('fi-form').addEventListener('submit', function (e) {
      e.preventDefault(); err('fi-err', '');
      var b = e.submitter || $('fi-go'); busy(b, true);
      FB.signInWithEmailAndPassword(auth, $('fi-email').value.trim(), $('fi-pass').value)
        .then(function () { if (window.CDTrack) window.CDTrack('files_signin'); })
        .catch(function (x) { err('fi-err', msgFor(x.code)); })
        .then(function () { busy(b, false); });
    });
    $('fi-reset').addEventListener('click', function () {
      var em = $('fi-email').value.trim();
      if (!em) { err('fi-err', 'Put in your email first, then tap this again.'); return; }
      FB.sendPasswordResetEmail(auth, em).then(function () { err('fi-err', ''); toast('If that email has an account, a reset link is on its way.'); })
        .catch(function () { toast('If that email has an account, a reset link is on its way.'); });
    });
    $('files-google').addEventListener('click', function () {
      err('fi-err', '');
      FB.signInWithPopup(auth, new FB.GoogleAuthProvider()).catch(function (x) { err('fi-err', msgFor(x.code)); });
    });
    $('fs-form').addEventListener('submit', function (e) {
      e.preventDefault(); err('fs-err', '');
      var b = $('fs-go'); busy(b, true);
      var email = $('fs-email').value.trim(), pass = $('fs-pass').value;
      var body = { businessName: $('fs-biz').value.trim(), ownerName: $('fs-name').value.trim(), email: email, password: pass,
        trade: profile.trade || '', phone: '', timeZone: (Intl.DateTimeFormat().resolvedOptions().timeZone || ''), source: { ref: 'site-files' } };
      // The tools' customer and job ride along as the first records, unless a
      // document is waiting to be saved (it carries the same customer).
      if (!readPending().length && profile.starter && profile.starterAt && Date.now() - profile.starterAt < 7 * 864e5) body.starter = profile.starter;
      var url = EMU ? 'http://127.0.0.1:5001/demo-crewdocket/us-central1/createOrg' : FN_BASE + '/createOrg';
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'unknown' }; }); })
        .then(function (j) {
          if (!j || !j.ok) { err('fs-err', msgFor(j && j.error)); busy(b, false); return null; }
          if (window.CDTrack) window.CDTrack('files_signup');
          return FB.signInWithEmailAndPassword(auth, email, pass);
        })
        .catch(function (x) { err('fs-err', msgFor(x && x.code)); busy(b, false); });
    });
    $('files-signout').addEventListener('click', function () { FB.signOut(auth); });
    $('files-setup-out').addEventListener('click', function () { FB.signOut(auth); });
    // Signed in with Google but no business yet: the server makes one for this login.
    $('fu-form').addEventListener('submit', function (e) {
      e.preventDefault(); err('fu-err', '');
      var b = $('fu-go'); busy(b, true);
      var user = auth.currentUser; if (!user) { busy(b, false); return; }
      user.getIdToken().then(function (tok) {
        var body = { businessName: $('fu-biz').value.trim(), ownerName: $('fu-name').value.trim(), trade: profile.trade || '',
          timeZone: (Intl.DateTimeFormat().resolvedOptions().timeZone || ''), source: { ref: 'site-files-google' } };
        if (!readPending().length && profile.starter && profile.starterAt && Date.now() - profile.starterAt < 7 * 864e5) body.starter = profile.starter;
        var url = EMU ? 'http://127.0.0.1:5001/demo-crewdocket/us-central1/claimOrg' : FN_BASE + '/claimOrg';
        return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body) });
      }).then(function (r) { return r.json().catch(function () { return { ok: false, error: 'unknown' }; }); })
        .then(function (j) {
          busy(b, false);
          if (!j || !j.ok) { err('fu-err', j && j.error === 'not-found' ? 'This isn’t switched on yet. Create your account with your email for now.' : msgFor(j && j.error)); return; }
          return enter(user);
        })
        .catch(function () { busy(b, false); err('fu-err', 'This isn’t switched on yet. Create your account with your email for now.'); });
    });
    [].forEach.call(document.querySelectorAll('[data-files-tab]'), function (t) {
      t.addEventListener('click', function () { state.tab = t.getAttribute('data-files-tab'); state.open = null; renderList(); });
    });
    $('files-search').addEventListener('input', function () { state.search = this.value.toLowerCase(); renderList(); });
    $('files-list').addEventListener('click', function (e) {
      var r = e.target.closest('[data-open]'); if (!r) return;
      state.open = { kind: state.tab, id: r.getAttribute('data-open') }; renderDetail();
      $('files-detail').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    $('files-print').addEventListener('click', function () { window.print(); });
    $('files-close').addEventListener('click', function () { state.open = null; renderDetail(); });

    // Back into the invoice maker: a copy of an invoice (regulars billed every
    // visit), or an invoice built from a quote. The maker keeps the business
    // details it already remembers; only the customer and the work change.
    function toInvoiceMaker(src) {
      var KEY = 'cd-invoice-maker-v1', cur = {};
      try { cur = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { cur = {}; }
      var maxNum = maxId(state.data.invoices, 'num');
      var b = (state.data.shared.settings && state.data.shared.settings.business) || {};
      var next = Object.assign({}, cur, {
        biz: cur.biz || b.name || profile.biz || '', phone: cur.phone || b.phone || '', email: cur.email || b.email || '',
        etr: cur.etr || b.etransferEmail || '',
        cust: src.customer || '', 'cust-addr': src.address || '', no: String(maxNum ? maxNum + 1 : (parseInt(cur.no, 10) || 1000) + 1),
        date: today(), note: src.note != null ? src.note : (cur.note || ''),
        lines: (src.lines || []).map(function (l) { return { desc: l.desc || '', qty: String(Number(l.qty) || 1), price: String(Number(l.price) || 0) }; })
      });
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { toast('Your browser blocked that. Try again outside private browsing.'); return; }
      location.href = '/invoice-maker';
    }
    $('files-copy').addEventListener('click', function () {
      if (!state.open) return;
      var id = state.open.id, d = state.data;
      if (state.open.kind === 'invoices') {
        var x = d.invoices.filter(function (i) { return String(i.id) === String(id); })[0]; if (!x) return;
        toInvoiceMaker({ customer: x.billToName, address: x.billToAddress, lines: x.items, note: x.notes });
      } else if (state.open.kind === 'quotes') {
        var q = d.quotes.filter(function (i) { return String(i.id) === String(id); })[0]; if (!q) return;
        toInvoiceMaker({ customer: q.clientName, address: q.clientAddress, lines: q.lines, note: '' });
      }
    });
    // Deleting asks twice: the button changes to say what will go, then acts.
    var delArmed = 0;
    $('files-delete').addEventListener('click', function () {
      if (!state.open) return;
      var btn = this;
      if (Date.now() - delArmed > 4000) {
        delArmed = Date.now();
        btn.textContent = state.open.kind === 'clients' ? 'Tap again to delete this customer' : 'Tap again to delete';
        setTimeout(function () { if (Date.now() - delArmed >= 4000) btn.textContent = 'Delete'; }, 4100);
        return;
      }
      delArmed = 0; btn.textContent = 'Delete';
      var col = state.open.kind, id = state.open.id;
      if (col === 'clients') {
        var linked = state.data.invoices.concat(state.data.quotes).some(function (r) { return String(r.clientId) === String(id); });
        if (linked) { toast('Delete this customer’s quotes and invoices first.'); return; }
      }
      store.remove('orgs/' + state.org + '/' + col + '/' + id).then(function () {
        state.open = null; return load();
      }).then(function () { renderHead(); renderList(); toast('Deleted.'); })
        .catch(function () { toast('That didn’t delete. Try again.'); });
    });

    function load() {
      var org = state.org;
      return Promise.all([
        store.get('orgs/' + org), store.get('orgs/' + org + '/meta/shared'), store.get('orgs/' + org + '/meta/counters'),
        store.list(org, 'clients'), store.list(org, 'quotes'), store.list(org, 'invoices')
      ]).then(function (r) {
        state.data = { org: r[0] || {}, shared: r[1] || {}, counters: r[2] || {}, clients: r[3], quotes: r[4], invoices: r[5] };
      });
    }
    function savePending() {
      var items = readPending();
      if (!items.length) return Promise.resolve([]);
      var by = (state.data.shared.settings && state.data.shared.settings.business && state.data.shared.settings.business.ownerName) || 'Owner';
      var saved = [];
      var chain = Promise.resolve();
      items.forEach(function (it) {
        chain = chain.then(function () {
          var plan = planSave(state.org, it, state.data, by);
          return store.commit(plan.writes).then(function () { saved.push(plan); return load(); });
        });
      });
      return chain.then(function () { clearPending(); return saved; });
    }

    function renderHead() {
      var d = state.data, o = d.org || {};
      var biz = (d.shared.settings && d.shared.settings.business && d.shared.settings.business.name) || o.name || profile.biz || 'Your business';
      $('files-biz').textContent = biz;
      var status = String(o.status || '');
      var line = status === 'active' ? 'CrewDocket plan' : 'Free account · your files are kept here';
      $('files-plan').textContent = line;
      $('files-count-clients').textContent = d.clients.length;
      $('files-count-quotes').textContent = d.quotes.length;
      $('files-count-invoices').textContent = d.invoices.length;
    }
    function rowsFor(tab) {
      var d = state.data, s = state.search;
      var clientName = function (id) { var c = d.clients.filter(function (x) { return String(x.id) === String(id); })[0]; return c ? c.name : ''; };
      var rows;
      if (tab === 'clients') rows = d.clients.map(function (c) { return { id: c.id, a: c.name || 'Customer', b: [c.address, c.phone].filter(Boolean).join(' · '), c: '', sort: c.name || '' }; });
      else if (tab === 'quotes') rows = d.quotes.map(function (x) { return { id: x.id, a: '#' + (x.num || x.id) + ' · ' + (x.clientName || clientName(x.clientId) || 'Customer'), b: (x.title || x.service || '') + (x.date ? ' · ' + prettyDate(x.date) : ''), c: money(x.grand || x.total), tag: x.status || '', sort: -Number(x.num || x.id) }; });
      else rows = d.invoices.map(function (x) { return { id: x.id, a: '#' + (x.num || x.id) + ' · ' + (x.billToName || clientName(x.clientId) || 'Customer'), b: (x.service || '') + (x.date ? ' · ' + prettyDate(x.date) : ''), c: money(x.grand), tag: x.paid ? 'paid' : 'unpaid', sort: -Number(x.num || x.id) }; });
      if (s) rows = rows.filter(function (r) { return (r.a + ' ' + r.b).toLowerCase().indexOf(s) >= 0; });
      rows.sort(function (x, y) { return typeof x.sort === 'number' ? x.sort - y.sort : String(x.sort).localeCompare(String(y.sort)); });
      return rows;
    }
    function renderList() {
      [].forEach.call(document.querySelectorAll('[data-files-tab]'), function (t) { var on = t.getAttribute('data-files-tab') === state.tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
      var rows = rowsFor(state.tab);
      var names = { clients: 'customers', quotes: 'quotes', invoices: 'invoices' };
      var empty = state.search ? 'Nothing matches “' + esc(state.search) + '”.'
        : state.tab === 'clients' ? 'Customers you save from the free tools appear here.'
        : 'No ' + names[state.tab] + ' yet. Make one in the free <a href="/' + (state.tab === 'quotes' ? 'quote' : 'invoice') + '-maker">' + (state.tab === 'quotes' ? 'quote' : 'invoice') + ' maker</a> and tap Save to my files.';
      $('files-list').innerHTML = rows.length ? rows.map(function (r) {
        return '<button type="button" class="files-row" data-open="' + esc(r.id) + '"><span class="files-row-a">' + esc(r.a) + '</span><span class="files-row-b">' + esc(r.b) + '</span>' +
          (r.c ? '<span class="files-row-c">' + esc(r.c) + (r.tag ? '<i class="files-tag files-tag-' + esc(r.tag) + '">' + esc(r.tag) + '</i>' : '') + '</span>' : '') + '</button>';
      }).join('') : '<p class="files-empty">' + empty + '</p>';
      renderDetail();
    }
    function bizBlock() {
      var b = (state.data.shared.settings && state.data.shared.settings.business) || {};
      var name = b.name || state.data.org.name || profile.biz || 'Your business';
      var ini = String(name).trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
      return { name: name, ini: ini, contact: [b.phone, b.email].filter(Boolean).join(' · '), etr: b.etransferEmail || '' };
    }
    function renderDetail() {
      var box = $('files-detail'), paper = $('files-paper');
      if (!state.open) { box.hidden = true; return; }
      var d = state.data, id = state.open.id, b = bizBlock();
      var head = function (label, num) { return '<header class="ip-head"><span class="ip-logo" aria-hidden="true">' + esc(b.ini) + '</span><div class="ip-biz"><b>' + esc(b.name) + '</b>' + (b.contact ? '<span>' + esc(b.contact) + '</span>' : '') + '</div><div class="ip-no"><span>' + label + '</span><b>#' + esc(num) + '</b></div></header>'; };
      var linesTable = function (lines) { return '<table class="ip-lines"><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody>' + (lines || []).map(function (l) { var q = Number(l.qty) || 1; return '<tr><td>' + esc(l.desc) + (q !== 1 ? '<span>' + esc(q) + ' × ' + money(l.price) + '</span>' : '') + '</td><td>' + money(round(q * Number(l.price || 0))) + '</td></tr>'; }).join('') + '</tbody></table>'; };
      var sum = function (sub, tax, grand, label) { return '<table class="ip-sum"><tbody><tr><td>Subtotal</td><td>' + money(sub) + '</td></tr>' + (Number(tax) ? '<tr><td>Tax</td><td>' + money(tax) + '</td></tr>' : '') + '<tr class="ip-total"><td>' + label + '</td><td>' + money(grand) + '</td></tr></tbody></table>'; };
      var html = '';
      if (state.open.kind === 'invoices') {
        var x = d.invoices.filter(function (i) { return String(i.id) === String(id); })[0]; if (!x) { box.hidden = true; return; }
        html = head('Invoice', x.num || x.id) +
          '<div class="ip-meta"><div><span>Bill to</span><b>' + esc(x.billToName) + '</b>' + (x.billToAddress ? '<em>' + esc(x.billToAddress) + '</em>' : '') + '</div><div><span>Date</span><b>' + esc(prettyDate(x.date)) + '</b></div><div><span>Status</span><b>' + (x.paid ? 'Paid' : 'Unpaid') + '</b></div></div>' +
          linesTable(x.items) + sum(x.total, x.hst, x.grand, x.paid ? 'Paid' : 'Total due') +
          (b.etr && !x.paid ? '<div class="ip-pay"><span>How to pay</span><b>Interac e-Transfer to ' + esc(b.etr) + '</b><em>Put invoice #' + esc(x.num || x.id) + ' in the message.</em></div>' : '') +
          (x.notes ? '<p class="ip-note">' + esc(x.notes) + '</p>' : '');
        $('files-upsell').innerHTML = '<b>Send it to ' + esc(x.billToName || 'them') + ' as a link?</b> In the full app they open it on their phone, copy your e-transfer address in a tap, and it&rsquo;s chased for you until it&rsquo;s paid.';
      } else if (state.open.kind === 'quotes') {
        var qx = d.quotes.filter(function (i) { return String(i.id) === String(id); })[0]; if (!qx) { box.hidden = true; return; }
        html = head('Quote', qx.num || qx.id) +
          '<div class="ip-meta"><div><span>For</span><b>' + esc(qx.clientName) + '</b>' + (qx.clientAddress ? '<em>' + esc(qx.clientAddress) + '</em>' : '') + '</div><div><span>Date</span><b>' + esc(prettyDate(qx.date)) + '</b></div><div><span>Status</span><b>' + esc(qx.status || 'draft') + '</b></div></div>' +
          linesTable(qx.lines) + sum(qx.subtotal, qx.hst, qx.grand, 'Total') +
          ((qx.bullets || []).length ? '<p class="ip-note"><b>' + esc(qx.bulletsTitle || 'What’s included') + ':</b> ' + qx.bullets.map(esc).join(' · ') + '</p>' : '') +
          (qx.notes ? '<p class="ip-note">' + esc(qx.notes) + '</p>' : '');
        $('files-upsell').innerHTML = '<b>Let ' + esc(qx.clientName || 'them') + ' accept it from their phone?</b> In the full app the quote goes as a link, you see when they open it, and accepting it books the job.';
      } else {
        var c = d.clients.filter(function (i) { return String(i.id) === String(id); })[0]; if (!c) { box.hidden = true; return; }
        var inv = d.invoices.filter(function (i) { return String(i.clientId) === String(c.id); });
        var qs = d.quotes.filter(function (i) { return String(i.clientId) === String(c.id); });
        var owed = round(inv.filter(function (i) { return !i.paid; }).reduce(function (s, i) { return s + (Number(i.grand) || 0); }, 0));
        html = '<header class="ip-head"><span class="ip-logo" aria-hidden="true">' + esc(String(c.name || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase()) + '</span><div class="ip-biz"><b>' + esc(c.name) + '</b>' + [c.address, c.phone, c.email].filter(Boolean).map(function (v) { return '<span>' + esc(v) + '</span>'; }).join('') + '</div></header>' +
          '<div class="ip-meta"><div><span>Invoices</span><b>' + inv.length + '</b></div><div><span>Quotes</span><b>' + qs.length + '</b></div><div><span>Owing</span><b>' + money(owed) + '</b></div></div>' +
          (inv.length ? '<table class="ip-lines"><thead><tr><th>Invoice</th><th>Amount</th></tr></thead><tbody>' + inv.map(function (i) { return '<tr><td>#' + esc(i.num || i.id) + ' · ' + esc(i.service || '') + '<span>' + esc(prettyDate(i.date)) + ' · ' + (i.paid ? 'paid' : 'unpaid') + '</span></td><td>' + money(i.grand) + '</td></tr>'; }).join('') + '</tbody></table>' : '');
        $('files-upsell').innerHTML = '<b>Book ' + esc(c.name || 'them') + '&rsquo;s next visit?</b> In the full app every customer has a schedule, a page of their own, and reminders that go out for you.';
      }
      paper.innerHTML = html;
      var copy = $('files-copy');
      copy.hidden = state.open.kind === 'clients';
      copy.textContent = state.open.kind === 'quotes' ? 'Make an invoice from this' : 'Make a copy';
      $('files-delete').textContent = 'Delete'; delArmed = 0;
      box.hidden = false;
    }

    function enter(user) {
      return user.getIdTokenResult(true).then(function (t) {
        var org = t.claims && t.claims.org;
        if (!org && MEM && local) org = 'memorg';
        if (!org) {
          show('files-setup'); $('files-setup-email').textContent = user.email || '';
          if (!$('fu-biz').value && profile.biz) $('fu-biz').value = profile.biz;
          if (!$('fu-name').value && user.displayName) $('fu-name').value = user.displayName;
          return;
        }
        state.user = user; state.org = org; state.role = t.claims.role || 'owner';
        show('files-in');
        $('files-list').innerHTML = '<p class="files-empty">Opening your files…</p>';
        return load().then(savePending).then(function (saved) {
          renderHead();
          if (saved.length) {
            if (window.CDTrack) window.CDTrack('files_saved');
            var last = saved[saved.length - 1];
            state.tab = last.kind === 'quote' ? 'quotes' : 'invoices';
            state.open = { kind: state.tab, id: String(last.id) };
            toast(saved.length === 1 ? last.label + ' saved to your files.' : saved.length + ' documents saved to your files.');
          }
          renderList();
        });
      }).catch(function (x) {
        show('files-in');
        $('files-list').innerHTML = '<p class="files-empty">Your files couldn&rsquo;t open (' + esc((x && (x.code || x.message)) || 'error') + '). Refresh to try again.</p>';
      });
    }
    // ─── Bring your customers: photos or pasted text, read into a list to review ───
    (function wireImport() {
      var IMPORT_URL = EMU ? 'http://127.0.0.1:5001/demo-crewdocket/us-central1/importRead' : FN_BASE + '/importRead';
      var box = $('files-import'); if (!box) return;
      var photos = [], found = [], busy = false;
      var status = $('fim-status'), list = $('fim-list'), review = $('fim-review'), go = $('fim-go');
      var say = function (msg, kind) { status.textContent = msg || ''; status.className = 'sayit-status' + (kind ? ' is-' + kind : ''); };
      var MSG = {
        'daily-cap': 'That’s today’s limit for reading customers in. Try again tomorrow.',
        'busy': 'It’s busy right now. Give it a minute and try again.',
        'off': 'This is switched off at the moment.',
        'office-only': 'Only the owner or office can bring customers in.',
        'nothing': 'Add a photo or paste a list first.',
        'too-long': 'That’s a lot of text. Paste it in two halves.',
        'too-much': 'That’s more than can be read in one go. Try fewer pages at a time.',
        'bad-photo': 'One of those photos couldn’t be used. Try a different one.',
        'declined': 'That couldn’t be read as customer records.',
        'failed': 'That didn’t work. Try again.'
      };
      fetch(IMPORT_URL).then(function (r) { return r.json(); }).then(function (j) { box.hidden = !(j && j.on); }).catch(function () { box.hidden = true; });

      function shrink(file) {
        return new Promise(function (resolve, reject) {
          var url = URL.createObjectURL(file), img = new Image();
          img.onload = function () {
            // Handwriting needs more detail than a house does: keep the long edge at 2000px.
            var k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
            var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            var data = c.toDataURL('image/jpeg', 0.86);
            resolve({ dataUrl: data, b64: data.slice(data.indexOf(',') + 1) });
          };
          img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
          img.src = url;
        });
      }
      function drawThumbs() {
        $('fim-thumbs').innerHTML = photos.map(function (p, i) { return '<li><img alt="Photo ' + (i + 1) + '" src="' + p.dataUrl + '"><button type="button" data-rm="' + i + '" aria-label="Remove photo ' + (i + 1) + '">×</button></li>'; }).join('');
        $('fim-add').textContent = photos.length ? (photos.length >= 4 ? 'Four added' : 'Add another') : 'Add photos';
      }
      $('fim-open').addEventListener('click', function () {
        var p = $('fim-panel'); p.hidden = !p.hidden; this.setAttribute('aria-expanded', p.hidden ? 'false' : 'true'); box.classList.toggle('open', !p.hidden);
      });
      $('fim-in').addEventListener('change', function () {
        var files = [].slice.call(this.files || []).slice(0, 4 - photos.length); this.value = '';
        if (!files.length) return;
        say('Getting the photos ready…');
        Promise.all(files.map(function (f) { return shrink(f).catch(function () { return null; }); })).then(function (l) {
          var ok = l.filter(Boolean); photos = photos.concat(ok).slice(0, 4);
          say(ok.length < l.length ? 'One of those couldn’t be read as a photo.' : ''); drawThumbs();
        });
      });
      $('fim-thumbs').addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (!b || busy) return; photos.splice(Number(b.getAttribute('data-rm')), 1); drawThumbs(); });

      var digits = function (v) { return String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); };
      function already(c) {
        var d = digits(c.phone), n = String(c.name || '').trim().toLowerCase();
        return state.data.clients.some(function (x) { return (d && digits(x.phone) === d) || String(x.name || '').trim().toLowerCase() === n; });
      }
      function drawReview() {
        var picked = found.filter(function (c) { return c.on; }).length;
        $('fim-count').textContent = found.length + (found.length === 1 ? ' customer read' : ' customers read') + ' · ' + picked + ' ticked';
        $('fim-save').textContent = picked ? 'Add ' + picked + (picked === 1 ? ' customer' : ' customers') : 'Nothing ticked';
        $('fim-save').disabled = !picked;
        $('fim-all').textContent = picked ? 'Untick all' : 'Tick all';
        list.innerHTML = found.map(function (c, i) {
          return '<li class="' + (c.on ? '' : 'off') + '"><label><input type="checkbox" data-i="' + i + '"' + (c.on ? ' checked' : '') + '>' +
            '<span class="fim-main"><b>' + esc(c.name) + '</b>' + (c.dup ? '<i class="files-tag">already in your files</i>' : '') +
            ([c.phone, c.email, c.address].filter(Boolean).length ? '<span>' + [c.phone, c.email, c.address].filter(Boolean).map(esc).join(' · ') + '</span>' : '') +
            (c.notes ? '<span class="fim-notes">' + esc(c.notes) + '</span>' : '') +
            (c.unsure ? '<span class="fim-unsure">Check: ' + esc(c.unsure) + '</span>' : '') + '</span></label></li>';
        }).join('');
      }
      list.addEventListener('change', function (e) { var i = e.target.getAttribute('data-i'); if (i == null) return; found[Number(i)].on = e.target.checked; drawReview(); });
      $('fim-all').addEventListener('click', function () { var any = found.some(function (c) { return c.on; }); found.forEach(function (c) { c.on = !any; }); drawReview(); });
      $('fim-cancel').addEventListener('click', function () { found = []; review.hidden = true; say(''); });

      go.addEventListener('click', function () {
        var text = $('fim-text').value.trim();
        if (busy) return;
        if (!photos.length && text.length < 8) { say(MSG.nothing, 'warn'); return; }
        busy = true; go.disabled = true; go.textContent = 'Reading…'; review.hidden = true;
        say(photos.length ? 'Reading ' + (photos.length === 1 ? 'the page' : 'each page') + '. A full page can take a minute.' : 'Reading the list…');
        var tokenP = MEM && !state.user.getIdToken ? Promise.resolve('test') : state.user.getIdToken();
        tokenP.then(function (tok) {
          return fetch(IMPORT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
            body: JSON.stringify({ images: photos.map(function (p) { return { media_type: 'image/jpeg', data: p.b64 }; }), text: text }) });
        }).then(function (r) { return r.json().catch(function () { return { ok: false, error: 'failed' }; }); })
          .catch(function () { return { ok: false, error: 'failed' }; })
          .then(function (j) {
            busy = false; go.disabled = false; go.textContent = 'Read them';
            if (!j || !j.ok) { say(MSG[j && j.error] || MSG.failed, 'warn'); return; }
            if (window.CDTrack) window.CDTrack('import_read');
            if (!j.customers.length) { say(j.comment || 'No customers could be read from that. Try a clearer photo, or paste the list.', 'warn'); return; }
            found = j.customers.map(function (c) { var dup = already(c); return { name: c.name, phone: c.phone, email: c.email, address: c.address, notes: c.notes, unsure: c.unsure, dup: dup, on: !dup }; });
            var extra = [j.unreadable ? j.unreadable + (j.unreadable === 1 ? ' entry' : ' entries') + ' couldn’t be read.' : '', j.comment || ''].filter(Boolean).join(' ');
            say(extra, extra ? 'warn' : '');
            review.hidden = false; drawReview();
            review.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          });
      });

      $('fim-save').addEventListener('click', function () {
        var picked = found.filter(function (c) { return c.on; });
        if (!picked.length || busy) return;
        busy = true; this.disabled = true;
        var counters = Object.assign({}, state.data.counters || {});
        var id = Math.max(maxId(state.data.clients), Number(counters.clients) || 0);
        var writes = picked.map(function (c) {
          var row = newClient(++id, { name: c.name, phone: c.phone, email: c.email, address: c.address, source: 'your own records' });
          row.notes = c.notes || '';
          return ['orgs/' + state.org + '/clients/' + row.id, row];
        });
        counters.clients = id;
        var chunks = []; for (var i = 0; i < writes.length; i += 200) chunks.push(writes.slice(i, i + 200));
        var chain = Promise.resolve();
        chunks.forEach(function (ch) { chain = chain.then(function () { return store.commit(ch); }); });
        chain.then(function () { return store.commit([['orgs/' + state.org + '/meta/counters', counters, true]]); })
          .then(load).then(function () {
            busy = false; found = []; photos = []; drawThumbs(); $('fim-text').value = ''; review.hidden = true; say('');
            state.tab = 'clients'; state.open = null; renderHead(); renderList();
            toast(picked.length + (picked.length === 1 ? ' customer' : ' customers') + ' added to your files.');
            if (window.CDTrack) window.CDTrack('import_saved');
          }).catch(function () { busy = false; $('fim-save').disabled = false; say('Saving didn’t finish. Try again.', 'warn'); });
      });
    })();

    FB.setPersistence(auth, FB.browserLocalPersistence).catch(function () { /* default persistence */ });
    FB.onAuthStateChanged(auth, function (user) {
      $('files-loading').hidden = true;
      if (!user) { state.user = null; state.data = null; show('files-out'); return; }
      enter(user);
    });
    $('files-open-app').setAttribute('href', APP);
    [].forEach.call(document.querySelectorAll('#files-in a[href^="https://app.crewdocket.com"]'), function (a) { a.addEventListener('click', function () { if (window.CDTrack) window.CDTrack('files_open_app'); }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
