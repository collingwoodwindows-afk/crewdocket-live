// track — first-party counting for crewdocket.com. No cookies, no ids, no IP
// stored: each event adds one to a daily total, nothing else. The site sends
// { e: event, p: path, r?: ref } with navigator.sendBeacon (text/plain, so no
// CORS preflight). Unknown events and odd paths are dropped, never stored.
//
//   analytics/day-YYYY-MM-DD  { events: { view: 12, ... }, paths: { 'invoice-maker': { view: 4, save_files: 1 } }, refs: { ... } }
//
// Read it with: node scripts/funnel-report.cjs (needs Firebase admin credentials).

'use strict';

const { onRequest } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const T = require('./lib/track.js');

exports.track = onRequest({ invoker: 'public', maxInstances: 5, memory: '256MiB' }, async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  const raw = Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));
  const ev = T.parse(raw);
  if (!ev) return res.status(204).end();
  try {
    const patch = T.patch(ev, FieldValue.increment(1));
    await admin.firestore().doc(`analytics/${T.dayKey()}`).set(patch, { merge: true });
  } catch (e) { /* counting must never break a page */ }
  return res.status(204).end();
});
