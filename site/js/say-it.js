// "Type it like you'd text it": a box at the top of a free tool. The owner
// describes the job in their own words and the tool's form fills itself in
// (functions/toolfill-fns.js). Shown only when the server says it's on.
//   CDSayIt({ el, tool: 'invoice'|'quote', example, apply(fields) })
(function () {
  'use strict';
  var URL_ = 'https://us-central1-crewdocket.cloudfunctions.net/toolFill';
  var MESSAGES = {
    'your-limit': 'That’s the limit for today from this connection. Fill it in by hand below.',
    'busy-today': 'This has hit its limit for today. Fill it in by hand below.',
    'busy': 'It’s busy right now. Give it a minute and try again.',
    'off': 'This is switched off at the moment. Fill it in by hand below.',
    'too-short': 'Say a bit more: who it’s for, what you did and the prices.',
    'too-long': 'That’s a lot. Trim it to the job and the prices.',
    'declined': 'That couldn’t be read as a job. Try describing the work and the prices.',
    'failed': 'That didn’t work. Try again, or fill it in by hand below.'
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var probe = null;
  function isOn() {
    if (probe) return probe;
    var cached = null;
    try { cached = sessionStorage.getItem('cd-fill-on'); } catch (e) { cached = null; }
    probe = cached != null ? Promise.resolve(cached === '1') : fetch(URL_).then(function (r) { return r.json(); }).then(function (j) {
      var on = !!(j && j.on);
      try { sessionStorage.setItem('cd-fill-on', on ? '1' : '0'); } catch (e) { /* fine */ }
      return on;
    }).catch(function () { return false; });
    return probe;
  }

  window.CDSayIt = function (o) {
    var el = o && o.el; if (!el) return;
    el.hidden = true;
    el.innerHTML =
      '<label for="sayit-' + o.tool + '"><b>Type it like you’d text it</b><span>Who it’s for, what you did, the prices. Or tap the mic on your keyboard and say it.</span></label>' +
      '<textarea id="sayit-' + o.tool + '" rows="3" maxlength="1500" placeholder="' + esc(o.example) + '"></textarea>' +
      '<div class="sayit-row"><button type="button" class="btn btn-primary btn-sm sayit-go">Fill it in</button><p class="sayit-status" role="status" aria-live="polite"></p></div>' +
      '<p class="sayit-fine">Read by an AI model (Claude) to fill in the form, then discarded. It only uses what you type and never makes up a price. <a href="/privacy">Privacy</a></p>';
    var ta = el.querySelector('textarea'), go = el.querySelector('.sayit-go'), status = el.querySelector('.sayit-status'), busy = false;
    var say = function (html, kind) { status.innerHTML = html || ''; status.className = 'sayit-status' + (kind ? ' is-' + kind : ''); };
    isOn().then(function (on) { el.hidden = !on; });
    function run() {
      var text = ta.value.trim();
      if (busy) return;
      if (text.length < 6) { say(MESSAGES['too-short'], 'warn'); ta.focus(); return; }
      busy = true; go.disabled = true; go.textContent = 'Reading…'; say('');
      fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: o.tool, text: text }) })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'failed' }; }); })
        .catch(function () { return { ok: false, error: 'failed' }; })
        .then(function (j) {
          busy = false; go.disabled = false; go.textContent = 'Fill it in';
          if (!j || !j.ok) { say(esc(MESSAGES[j && j.error] || MESSAGES.failed), 'warn'); return; }
          var miss = (j.fields && j.fields.missing) || [];
          if (j.empty) { say(esc(miss[0] || 'Nothing to fill in from that. Describe the job and the prices.'), 'warn'); return; }
          o.apply(j.fields);
          say('<b>Filled in.</b> ' + (miss.length ? 'Check: ' + miss.map(esc).join(' ') : 'Check it over below.'), miss.length ? 'warn' : 'ok');
          if (window.CDTrack) window.CDTrack('tool_fill');
        });
    }
    go.addEventListener('click', run);
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); } });
    // Typing here must not re-render the tool's form.
    ['input', 'change'].forEach(function (ev) { ta.addEventListener(ev, function (e) { e.stopPropagation(); }); });
  };
})();
