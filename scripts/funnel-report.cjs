#!/usr/bin/env node
// The crewdocket.com funnel from the daily counters (functions/track-fns.js).
// Usage: node scripts/funnel-report.cjs [days=14]
// Reads Firestore over REST with the Firebase CLI login on this machine
// (XDG_CONFIG_HOME=~/.fbconfig). Read-only.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const days = Math.max(1, Math.min(90, parseInt(process.argv[2], 10) || 14));
const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.fbconfig/configstore/firebase-tools.json'), 'utf8'));
const CLIENT = { id: '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com', secret: 'j9iVZfS8kkCEFUPaAeJV0sAi' }; // the Firebase CLI's public OAuth client

async function token() {
  const t = cfg.tokens || {};
  if (t.access_token && t.expires_at && t.expires_at - Date.now() > 60e3) return t.access_token;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: CLIENT.id, client_secret: CLIENT.secret })
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('Could not refresh the Firebase login: run `firebase login` again.');
  return j.access_token;
}
const val = (v) => v == null ? 0 : v.integerValue != null ? Number(v.integerValue) : v.doubleValue != null ? Number(v.doubleValue) : 0;
const mapOf = (f) => (f && f.mapValue && f.mapValue.fields) || {};

(async () => {
  const tok = await token();
  const totals = { events: {}, paths: {}, refs: {} };
  const perDay = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/crewdocket/databases/(default)/documents/analytics/day-${d}`, { headers: { Authorization: 'Bearer ' + tok } });
    if (r.status === 404) { perDay.push([d, 0, 0]); continue; }
    const doc = await r.json();
    const f = doc.fields || {};
    const ev = mapOf(f.events);
    for (const [k, v] of Object.entries(ev)) totals.events[k] = (totals.events[k] || 0) + val(v);
    for (const [p, m] of Object.entries(mapOf(f.paths))) {
      totals.paths[p] = totals.paths[p] || {};
      for (const [k, v] of Object.entries(mapOf(m))) totals.paths[p][k] = (totals.paths[p][k] || 0) + val(v);
    }
    for (const [k, v] of Object.entries(mapOf(f.refs))) totals.refs[k] = (totals.refs[k] || 0) + val(v);
    perDay.push([d, val(ev.view), val(ev.start_free)]);
  }
  const E = totals.events;
  const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '—';
  console.log(`\ncrewdocket.com, last ${days} days\n`);
  console.log('Funnel');
  console.log(`  Page views             ${E.view || 0}`);
  console.log(`  Start free taps        ${E.start_free || 0}   (${pct(E.start_free || 0, E.view || 0)} of views)`);
  console.log(`  Sample business opens  ${E.demo || 0}`);
  console.log(`  Tool prints            ${E.tool_print || 0}`);
  console.log(`  Save to my files       ${E.save_files || 0}`);
  console.log(`  Estimates to quotes    ${E.estimate_quote || 0}`);
  console.log(`  Free accounts made     ${E.files_signup || 0}`);
  console.log(`  Files sign-ins         ${E.files_signin || 0}`);
  console.log(`  Open the full app      ${E.files_open_app || 0}`);
  console.log('\nPages (views · start free)');
  Object.entries(totals.paths).sort((a, b) => (b[1].view || 0) - (a[1].view || 0)).slice(0, 25)
    .forEach(([p, m]) => console.log(`  ${p.padEnd(34)} ${String(m.view || 0).padStart(6)} · ${m.start_free || 0}`));
  console.log('\nStart free, by where it was tapped');
  Object.entries(totals.refs).sort((a, b) => b[1] - a[1]).forEach(([r, n]) => console.log(`  ${r.padEnd(34)} ${n}`));
  console.log('\nBy day (views · start free)');
  perDay.forEach(([d, v, s]) => console.log(`  ${d}  ${String(v).padStart(5)} · ${s}`));
  console.log('');
})().catch((e) => { console.error(e.message); process.exit(1); });
