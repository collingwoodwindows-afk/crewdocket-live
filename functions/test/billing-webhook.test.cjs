// node test/billing-webhook.test.cjs — billingWebhook end to end against an
// in-memory Firestore and a fake Stripe: signed events in, billing/{org} and
// invoice lines out.
'use strict';
const assert = require('node:assert/strict');
process.env.BILLING_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.STRIPE_API_BASE = 'https://stripe.fake';

// ── a tiny Firestore: docs, merge with nested increment, one range query, transactions ──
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
const put = (path, v, o) => store.set(path, o && o.merge ? merge(store.get(path), v) : merge({}, v));
const doc = (path) => ({ path, async get() { const d = store.get(path); return { exists: !!d, data: () => d }; }, async set(v, o) { put(path, v, o); }, async update(v) { put(path, v, { merge: true }); } });
function collection(path) {
  const filters = [];
  const q = {
    where(f, op, v) { filters.push([f, op, v]); return q; },
    async get() {
      const docs = [...store.entries()].filter(([k]) => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/')).map(([, v]) => v)
        .filter((d) => filters.every(([f, op, v]) => op === '>=' ? d[f] >= v : op === '<' ? d[f] < v : op === '==' ? d[f] === v : true));
      return { size: docs.length, forEach: (fn) => docs.forEach((d) => fn({ data: () => d })) };
    }
  };
  return q;
}
const fakeDb = {
  doc, collection,
  async runTransaction(fn) { return fn({ get: (r) => r.get(), set: (r, v, o) => put(r.path, v, o) }); }
};
const adminPath = require.resolve('firebase-admin');
require.cache[adminPath] = { id: adminPath, filename: adminPath, loaded: true, exports: { firestore: () => fakeDb } };

// ── a fake Stripe that records invoice items ──
const items = [];
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://stripe.fake/v1/invoiceitems')) {
    const p = new URLSearchParams(init.body);
    items.push({ invoice: p.get('invoice'), amount: Number(p.get('amount')), description: p.get('description') });
    return { ok: true, json: async () => ({ id: 'ii_' + items.length }) };
  }
  return { ok: false, status: 404, json: async () => ({ error: { message: 'unexpected ' + url } }) };
};

const S = require('../lib/stripe.js');
const P = require('../lib/plan.js');
const { billingWebhook } = require('../billing-fns.js');

function call(event, { sign = true } = {}) {
  const raw = JSON.stringify(event);
  const headers = { 'stripe-signature': sign ? S.signPayload(raw, process.env.BILLING_WEBHOOK_SECRET) : 't=1,v1=00' };
  return new Promise((resolve) => {
    const res = { code: 0, status(c) { this.code = c; return this; }, send(b) { resolve({ code: this.code, body: b }); return this; } };
    billingWebhook({ method: 'POST', rawBody: Buffer.from(raw), get: (h) => headers[h.toLowerCase()], headers }, res);
  });
}
const ts = (y, m, d) => Date.UTC(y, m - 1, d) / 1000;
const invoice = (id, { start, end, amount = 4900, interval = 'month', org = 'orgA' } = {}) => ({
  id: 'evt_' + id, type: 'invoice.created', data: { object: {
    id, status: 'draft', billing_reason: 'subscription_cycle', customer: 'cus_1', currency: 'cad',
    subscription_details: { metadata: { org } },
    lines: { data: [{ amount, period: { start, end }, price: { id: 'price_m', recurring: { interval } } }] }
  } }
});

(async () => {
  let r = await call({ type: 'customer.subscription.created', data: { object: {} } }, { sign: false });
  assert.equal(r.code, 400, 'unsigned events are refused');

  r = await call({ id: 'evt_1', type: 'customer.subscription.created', data: { object: {
    id: 'sub_1', status: 'active', customer: 'cus_1', cancel_at_period_end: false, metadata: { org: 'orgA', founding: 'true' },
    items: { data: [{ price: { id: 'price_found', recurring: { interval: 'month' } }, current_period_end: 1900000000 }] } } } });
  assert.equal(r.code, 200);
  const b = store.get('billing/orgA');
  assert.equal(b.tier, 'crew'); assert.equal(b.founding, true); assert.equal(b.interval, 'month');
  assert.equal(store.get('orgs/orgA').plan.tier, 'crew', 'the app reads its plan from the business record');
  assert.equal(P.planState(null, b, 1800000000000).tier, 'crew');

  // December: 2 jobs done, 312 bulk texts. January's bill gets both lines.
  store.set('orgs/orgA/jobs/1', { id: 1, date: '2026-12-03', status: 'done' });
  store.set('orgs/orgA/jobs/2', { id: 2, date: '2026-12-20', status: 'done' });
  store.set('orgs/orgA/jobs/3', { id: 3, date: '2026-12-22', status: 'scheduled' });
  store.set('orgs/orgA/jobs/4', { id: 4, date: '2027-01-02', status: 'done' });
  store.set('billing/orgA', { ...store.get('billing/orgA'), bulkUnbilled: 312 });
  const jan = invoice('in_jan', { start: ts(2027, 1, 1), end: ts(2027, 2, 1) });
  r = await call(jan);
  assert.equal(r.body, 'invoice: bulk,quiet');
  assert.deepEqual(items.map((i) => [i.invoice, i.amount]), [['in_jan', 624], ['in_jan', -4400]]);
  assert.match(items[1].description, /2 jobs finished last month/);
  assert.equal(store.get('billing/orgA').bulkUnbilled, 0);

  // Stripe retries the same event: nothing is added twice.
  r = await call(jan);
  assert.equal(r.body, 'invoice: already-adjusted');
  assert.equal(items.length, 2);

  // A busy month: no credit.
  for (let i = 10; i < 16; i++) store.set('orgs/orgA/jobs/' + i, { id: i, date: '2027-05-0' + (i - 9), status: 'done' });
  r = await call(invoice('in_jun', { start: ts(2027, 6, 1), end: ts(2027, 7, 1) }));
  assert.equal(r.body, 'invoice: none');
  assert.equal(items.length, 2);

  // Yearly plans get no quiet credit; non-cycle invoices are left alone.
  r = await call(invoice('in_y', { start: ts(2027, 2, 1), end: ts(2028, 2, 1), amount: 49000, interval: 'year' }));
  assert.equal(r.body, 'invoice: none');
  const first = invoice('in_first', { start: ts(2027, 1, 1), end: ts(2027, 2, 1) }); first.data.object.billing_reason = 'subscription_create';
  r = await call(first);
  assert.equal(r.body, 'invoice: skip');

  store.set('textingAccounts/orgA', { number: '+17055550101', status: 'active', subSid: 'AC1', numberSid: 'PN1' });
  // Cancelled: back to free, and the business record says so.
  await call({ id: 'evt_9', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', status: 'canceled', customer: 'cus_1', metadata: { org: 'orgA' } } } });
  assert.equal(P.planState(null, store.get('billing/orgA'), 1800000000000).tier, 'free');
  assert.equal(store.get('orgs/orgA').plan.status, 'canceled');
  assert.ok(store.get('textingAccounts/orgA').releaseAfter, 'cancelling holds the number for release');
  await call({ id: 'evt_9b', type: 'customer.subscription.created', data: { object: { id: 'sub_2', status: 'active', customer: 'cus_1', metadata: { org: 'orgA' },
    items: { data: [{ price: { id: 'price_m', recurring: { interval: 'month' } }, current_period_end: 1900000000 }] } } } });
  assert.equal(store.get('textingAccounts/orgA').releaseAfter, null, 'coming back keeps the number');

  // Not ours, or malformed: ignored.
  r = await call({ id: 'evt_10', account: 'acct_x', type: 'customer.subscription.created', data: { object: { metadata: { org: 'orgB' } } } });
  assert.match(r.body, /ignored/); assert.equal(store.has('billing/orgB'), false);
  r = await call({ id: 'evt_11', type: 'customer.subscription.created', data: { object: { metadata: { org: '../evil' } } } });
  assert.equal(r.body, 'no org');

  console.log('billing webhook: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
