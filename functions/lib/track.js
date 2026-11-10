// The pure half of track-fns.js: which events and paths are counted, and how
// they're keyed. Plain node; tested in test/track.test.cjs.
'use strict';

// Everything the site may count. Anything else is dropped.
const EVENTS = new Set([
  'view',            // a page was opened
  'start_free',      // a sign-up link was tapped
  'demo',            // the sample business was opened
  'tool_print',      // a tool's print button
  'save_files',      // Save to my files (invoice or quote maker)
  'estimate_quote',  // Price a house -> Make this a quote
  'files_signup',    // a free account was created on /files
  'files_signin',    // someone signed in on /files
  'files_saved',     // documents landed in an account
  'files_open_app',  // Open the full app, from /files
  'film_play',       // the hero film was played by hand
  'photo_count',     // windows counted from photos (Price a house)
  'tool_fill',       // a tool filled in from a typed description
  'import_read',     // customers read from photos or pasted text (Your files)
  'import_saved'     // those customers saved
]);
const MAX_BODY = 400;

/** A path as a short key: '/invoice-maker' -> 'invoice-maker', '/' -> 'home', '/help/sales-tax' -> 'help--sales-tax'. */
function pathKey(p) {
  const s = String(p || '').split(/[?#]/)[0].replace(/\.html$/, '').replace(/\/+$/, '');
  if (s === '' ) return 'home';
  if (!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(s)) return '';
  return s.slice(1).replace(/\//g, '--');
}

/** A sign-up ref tag, kept only if it looks like ours (site-..., demo). */
function refKey(r) {
  const s = String(r || '').toLowerCase();
  return /^(site|demo)[a-z0-9-]{0,40}$/.test(s) ? s : '';
}

/** @returns {{ e: string, p: string, r: string }|null} */
function parse(raw) {
  if (!raw || raw.length > MAX_BODY) return null;
  let o;
  try { o = JSON.parse(raw); } catch (_) { return null; }
  if (!o || typeof o !== 'object') return null;
  const e = String(o.e || '');
  if (!EVENTS.has(e)) return null;
  const p = pathKey(o.p);
  if (!p) return null;
  return { e, p, r: refKey(o.r) };
}

function dayKey(now = Date.now()) {
  return 'day-' + new Date(now).toISOString().slice(0, 10);
}

/** The merge-write for one event. `inc` is FieldValue.increment(1) (injected so this stays pure). */
function patch(ev, inc) {
  const out = { events: { [ev.e]: inc }, paths: { [ev.p]: { [ev.e]: inc } } };
  if (ev.r) out.refs = { [ev.r]: inc };
  return out;
}

module.exports = { EVENTS, MAX_BODY, pathKey, refKey, parse, dayKey, patch };
