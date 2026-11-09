// node test/billing-webhook.test.cjs — billingWebhook end to end against an
// in-memory Firestore: signed Stripe events in, billing/{org} out.
'use strict';
const assert = require('node:assert/strict');
process.env.BILLING_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.STRIPE_SECRET_KEY = 'sk_test_x';

// ── a tiny Firestore: set (merge, nested increment), get, transactions ──
const store = new Map();
const INC = Symbol('inc');
const fsMod = require('firebase-admin/firestore');
fsMod.FieldValue.increment = (n) => ({ [INC]: n });
fsMod.FieldValue.serverTimestamp = () => 'ts';
function merge(cur, patch) {
  const out = { ...(cur || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === 'object' && INC in v) out[k] = (Number(out[k]) || 0) + v[INC];
    else if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = merge(out[k], v);
    else out[k] = v;
  }
  return out;
}
const doc = (path) => ({
  path,
  async get() { const d = store.get(path); return { exists: !!d, data: () => d }; },
  async set(v, o) { store.set(path, o && o.merge ? merge(store.get(path), v) : merge({}, v)); }
});
const fakeDb = {
  doc,
  async runTransaction(fn) {
    return fn({ get: (r) => r.get(), set: (r, v, o) => { store.set(r.path, o && o.merge ? merge(store.get(r.path), v) : merge({}, v)); } });
  }
};
const adminPath = require.resolve('firebase-admin');
require.cache[adminPath] = { id: adminPath, filename: adminPath, loaded: true, exports: { firestore: () => fakeDb } };

const S = require('../lib/stripe.js');
const { billingWebhook } = require('../billing-fns.js');

function call(event, { sign = true } = {}) {
  const raw = JSON.stringify(event);
  const headers = { 'stripe-signature': sign ? S.signPayload(raw, process.env.BILLING_WEBHOOK_SECRET) : 't=1,v1=00' };
  return new Promise((resolve) => {
    const res = { code: 0, status(c) { this.code = c; return this; }, send(b) { resolve({ code: this.code, body: b }); return this; } };
    billingWebhook({ method: 'POST', rawBody: Buffer.from(raw), get: (h) => headers[h.toLowerCase()], headers }, res);
  });
}

(async () => {
  let r = await call({ type: 'customer.subscription.created', data: { object: {} } }, { sign: false });
  assert.equal(r.code, 400, 'unsigned events are refused');

  r = await call({ id: 'evt_1', type: 'customer.subscription.created', data: { object: {
    id: 'sub_1', status: 'active', customer: 'cus_1', cancel_at_period_end: false,
    metadata: { org: 'orgA', founding: 'true' },
    items: { data: [{ price: { id: 'price_found' }, current_period_end: 1900000000 }] } } } });
  assert.equal(r.code, 200);
  let b = store.get('billing/orgA');
  assert.equal(b.tier, 'pro'); assert.equal(b.status, 'active'); assert.equal(b.founding, true); assert.equal(b.customerId, 'cus_1');
  const P = require('../lib/plan.js');
  assert.equal(P.planState(b, 1800000000000).tier, 'pro');

  // A pack, delivered twice by Stripe, credits once.
  const pack = { id: 'evt_2', type: 'checkout.session.completed', data: { object: {
    id: 'cs_pack_1', payment_status: 'paid', metadata: { org: 'orgA', kind: 'pack', pack: 'texts-500', month: 'month-2026-11' } } } };
  await call(pack); await call(pack);
  b = store.get('billing/orgA');
  assert.equal(b.packs['month-2026-11'], 500);
  assert.equal(P.monthlyAllowance(P.planState(b, 1800000000000), b, 'month-2026-11'), 1250);

  // Cancelled: back to free.
  await call({ id: 'evt_3', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', status: 'canceled', customer: 'cus_1', metadata: { org: 'orgA' } } } });
  assert.equal(P.planState(store.get('billing/orgA'), 1800000000000).tier, 'free');

  // Connected-account events are not ours; bad org ids are ignored.
  r = await call({ id: 'evt_4', account: 'acct_x', type: 'customer.subscription.created', data: { object: { metadata: { org: 'orgB' } } } });
  assert.match(r.body, /ignored/); assert.equal(store.has('billing/orgB'), false);
  r = await call({ id: 'evt_5', type: 'customer.subscription.created', data: { object: { metadata: { org: '../evil' } } } });
  assert.equal(r.body, 'no org');

  console.log('billing webhook: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
