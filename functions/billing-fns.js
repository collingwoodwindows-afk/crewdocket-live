// CrewDocket's own billing — the one paid plan (Crew), on the PLATFORM Stripe
// account (not a business's connected account; see stripe-fns.js).
//
//   billingStatus     callable (any member)  plan, trial clock, what's switched on, texts this month
//   billingCheckout   callable (owner) { interval: 'month'|'year', founding?: true }
//   billingPortal     callable (owner)  Stripe's page to change card, switch monthly/yearly or cancel
//   trialExtend       callable (owner)  the one-time 30 more days, if nothing was sent yet
//   billingWebhook    POST from Stripe (platform endpoint): writes billing/{org}, and on each
//                     new monthly bill adds bulk-text charges and the quiet-month credit
//
// Rules live in lib/plan.js. Nothing is charged until Sam creates the prices and
// sets them here. Setup (Sam, one time):
//   1. Stripe → Products: "CrewDocket" with CAD prices $49/month, $490/year and
//      $29/month (founding). Set PRO_PRICE_MONTH, PRO_PRICE_YEAR, FOUNDING_PRICE_MONTH.
//   2. Settings → Billing → Customer portal: allow card updates, cancel, and
//      switching between the monthly and yearly prices.
//   3. Developers → Webhooks → Add endpoint, "Events on your account":
//      https://us-central1-crewdocket.cloudfunctions.net/billingWebhook
//      events: checkout.session.completed, customer.subscription.created,
//      customer.subscription.updated, customer.subscription.deleted, invoice.created
//      firebase functions:secrets:set BILLING_WEBHOOK_SECRET  (whsec_…)
//   4. Set PLANS_ON=true when the app's plan screens ship, then redeploy.

'use strict';

const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const S = require('./lib/stripe.js');
const PL = require('./lib/plan.js');
const { createStripe } = require('./lib/stripe-rest.js');
const { requireMember } = require('./lib/http.js');

const STRIPE_SECRET_KEY = defineSecret('STRIPE_SECRET_KEY');
const BILLING_WEBHOOK_SECRET = defineSecret('BILLING_WEBHOOK_SECRET');
const STRIPE_API_BASE = defineString('STRIPE_API_BASE', { default: 'https://api.stripe.com' });
const APP_ORIGIN = defineString('APP_ORIGIN', { default: 'https://app.crewdocket.com' });
const PRO_PRICE_MONTH = defineString('PRO_PRICE_MONTH', { default: '' });
const PRO_PRICE_YEAR = defineString('PRO_PRICE_YEAR', { default: '' });
const FOUNDING_PRICE_MONTH = defineString('FOUNDING_PRICE_MONTH', { default: '' });
const FOUNDING_LIMIT = defineString('FOUNDING_LIMIT', { default: '50' });
const PLANS_ON = defineString('PLANS_ON', { default: 'false' });

const db = () => admin.firestore();
const billingRef = (org) => db().doc(`billing/${org}`);
const ORG_RE = /^[A-Za-z0-9_-]{1,64}$/;
const monthKey = (now = Date.now()) => 'month-' + new Date(now).toISOString().slice(0, 7);

function stripe() {
  const k = String(STRIPE_SECRET_KEY.value() || '').trim();
  if (!/^(sk|rk)_(live|test)_/.test(k)) throw new HttpsError('unavailable', 'not-configured');
  return createStripe({ secretKey: k, apiBase: STRIPE_API_BASE.value() });
}
function requireOwner(request) {
  const me = requireMember(request);
  if (me.role !== 'owner') throw new HttpsError('permission-denied', 'Only the owner can change the plan.');
  return me;
}
const price = (p) => { const v = String(p.value() || '').trim(); return /^price_/.test(v) ? v : ''; };
const settingsUrl = (q) => `${String(APP_ORIGIN.value()).replace(/\/+$/, '')}/#/settings/plan${q ? '?' + q : ''}`;

/** How many quotes and invoices this business has sent through CrewDocket. */
async function sentCount(org) {
  const [inv, q] = await Promise.all([
    db().collection(`orgs/${org}/invoices`).where('shared', '==', true).limit(1).get(),
    db().collection(`orgs/${org}/quotes`).where('status', 'in', ['sent', 'accepted', 'declined']).limit(1).get()
  ]);
  return inv.size + q.size;
}

exports.billingStatus = onCall(async (request) => {
  const me = requireMember(request);
  const mk = monthKey();
  const [o, b, u] = await Promise.all([db().doc(`orgs/${me.org}`).get(), billingRef(me.org).get(), db().doc(`orgs/${me.org}/usage/${mk}`).get()]);
  const org = o.data() || null, billing = b.data() || null;
  const state = PL.planState(org, billing);
  const owner = me.role === 'owner';
  return {
    ok: true, plansOn: String(PLANS_ON.value()) === 'true',
    tier: state.tier, daysLeft: state.daysLeft, can: PL.entitlements(state),
    trialExtended: !!(org && org.trialExtended),
    textsThisMonth: PL.monthlyUsed(u.data() || null),
    ...(owner && billing ? { status: billing.status || null, periodEnd: billing.periodEnd || 0, cancelAtPeriodEnd: billing.cancelAtPeriodEnd === true, founding: billing.founding === true, interval: billing.interval || '' } : {})
  };
});

exports.billingCheckout = onCall({ secrets: [STRIPE_SECRET_KEY] }, async (request) => {
  const me = requireOwner(request);
  const interval = request.data?.interval === 'year' ? 'year' : 'month';
  const wantFounding = request.data?.founding === true && interval === 'month';
  const [o, b] = await Promise.all([db().doc(`orgs/${me.org}`).get(), billingRef(me.org).get()]);
  const billing = b.data() || null;
  if (PL.planState(o.data() || null, billing).tier === 'crew') throw new HttpsError('already-exists', 'already-paid');

  let priceId = interval === 'year' ? price(PRO_PRICE_YEAR) : price(PRO_PRICE_MONTH);
  let founding = false;
  if (wantFounding && price(FOUNDING_PRICE_MONTH)) {
    const taken = (await db().collection('billing').where('founding', '==', true).count().get()).data().count;
    if (taken < (Number(FOUNDING_LIMIT.value()) || 50)) { priceId = price(FOUNDING_PRICE_MONTH); founding = true; }
  }
  if (!priceId) throw new HttpsError('unavailable', 'not-configured');

  const session = await stripe().createCheckoutSession({
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    client_reference_id: me.org,
    ...(billing && billing.customerId ? { customer: billing.customerId } : { customer_email: request.auth.token.email || undefined }),
    subscription_data: { metadata: { org: me.org, founding: founding ? 'true' : 'false' } },
    metadata: { org: me.org, kind: 'crew' },
    allow_promotion_codes: true,
    success_url: settingsUrl('upgraded=1'),
    cancel_url: settingsUrl()
  }, `crew-${me.org}-${interval}-${founding ? 'f' : 's'}-${new Date().toISOString().slice(0, 13)}`);
  return { ok: true, url: session.url, founding };
});

exports.billingPortal = onCall({ secrets: [STRIPE_SECRET_KEY] }, async (request) => {
  const me = requireOwner(request);
  const billing = (await billingRef(me.org).get()).data() || {};
  if (!billing.customerId) throw new HttpsError('failed-precondition', 'no-subscription');
  const s = await stripe().createPortalSession({ customer: billing.customerId, returnUrl: settingsUrl() });
  return { ok: true, url: s.url };
});

exports.trialExtend = onCall(async (request) => {
  const me = requireOwner(request);
  const ref = db().doc(`orgs/${me.org}`);
  const org = (await ref.get()).data() || {};
  const r = PL.trialExtension(org, { sentCount: await sentCount(me.org) });
  if (!r.ok) throw new HttpsError('failed-precondition', r.reason);
  await ref.update({ trialEndsAt: r.trialEndsAt, trialExtended: true, trialExtendedAt: new Date().toISOString() });
  return { ok: true, trialEndsAt: r.trialEndsAt };
});

/** Jobs finished between two dates (YYYY-MM-DD, end exclusive). Range on one field; status filtered here. */
async function jobsDone(org, fromDay, toDay) {
  const snap = await db().collection(`orgs/${org}/jobs`).where('date', '>=', fromDay).where('date', '<', toDay).get();
  let n = 0;
  snap.forEach((d) => { if ((d.data() || {}).status === 'done') n++; });
  return n;
}

/** On each new subscription bill: bulk texts since the last bill, and the quiet-month credit. */
async function adjustInvoice(inv) {
  if (inv.status !== 'draft' || inv.billing_reason !== 'subscription_cycle') return 'skip';
  const lines = (inv.lines && inv.lines.data) || [];
  const planLine = lines.find((l) => l.price && l.price.recurring);
  const meta = (planLine && planLine.metadata) || {};
  const subMeta = (inv.subscription_details && inv.subscription_details.metadata) || {};
  const org = ORG_RE.test(String(subMeta.org || meta.org || '')) ? (subMeta.org || meta.org) : null;
  if (!org || !planLine) return 'no-org';
  const st = stripe();
  const done = [];

  // Bulk texts: everything counted since the last bill, cleared in the same step.
  const bRef = billingRef(org);
  const bulk = await db().runTransaction(async (tx) => {
    const b = (await tx.get(bRef)).data() || {};
    const marked = b.lastAdjustedInvoice === inv.id;
    const n = marked ? 0 : Math.max(0, Math.floor(Number(b.bulkUnbilled) || 0));
    if (!marked) tx.set(bRef, { bulkUnbilled: 0, lastAdjustedInvoice: inv.id }, { merge: true });
    return marked ? -1 : n;
  });
  if (bulk === -1) return 'already-adjusted';
  if (bulk > 0) {
    await st.createInvoiceItem({ customer: inv.customer, invoice: inv.id, currency: inv.currency || 'cad', amount: PL.bulkCents(bulk), description: `Bulk texts: ${bulk} at ${PL.BULK_CENTS_PER_SEGMENT}¢` });
    done.push('bulk');
  }

  // Quiet month (monthly plans only): the period that just ended.
  const interval = planLine.price.recurring.interval;
  const start = Number(planLine.period && planLine.period.start) * 1000;
  const end = Number(planLine.period && planLine.period.end) * 1000;
  if (interval === 'month' && start && end) {
    const prevStart = new Date(start - (end - start)).toISOString().slice(0, 10);
    const prevEnd = new Date(start).toISOString().slice(0, 10);
    const jobs = await jobsDone(org, prevStart, prevEnd);
    const credit = PL.quietCreditCents(planLine.amount, jobs);
    if (credit < 0) {
      await st.createInvoiceItem({ customer: inv.customer, invoice: inv.id, currency: inv.currency || 'cad', amount: credit, description: `Quiet month: ${jobs} job${jobs === 1 ? '' : 's'} finished last month` });
      done.push('quiet');
    }
  }
  return done.join(',') || 'none';
}

exports.billingWebhook = onRequest({ secrets: [STRIPE_SECRET_KEY, BILLING_WEBHOOK_SECRET], invoker: 'public' }, async (req, res) => {
  if (req.method !== 'POST') return res.status(405).send('POST only');
  const secret = String(BILLING_WEBHOOK_SECRET.value() || '').trim();
  if (!/^whsec_/.test(secret)) return res.status(503).send('not configured');
  if (!S.verifySignature(req.rawBody, req.get('stripe-signature') || '', secret)) {
    logger.warn('billingWebhook: bad signature');
    return res.status(400).send('bad signature');
  }
  let event;
  try { event = JSON.parse(Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : String(req.rawBody)); }
  catch (_) { return res.status(400).send('bad body'); }
  // Connected-account events belong to stripeWebhook, never here.
  if (event.account) return res.status(200).send('ignored: connected account');

  const obj = (event.data && event.data.object) || {};
  const meta = obj.metadata || {};
  try {
    if (/^customer\.subscription\.(created|updated|deleted)$/.test(event.type)) {
      const org = ORG_RE.test(String(meta.org || '')) ? meta.org : null;
      if (!org) { logger.warn('billingWebhook: subscription without org', { id: obj.id }); return res.status(200).send('no org'); }
      const patch = PL.subscriptionPatch(obj);
      if (event.type === 'customer.subscription.deleted') patch.status = 'canceled';
      if (meta.founding === 'true') patch.founding = true;
      await billingRef(org).set({ ...patch, updatedAt: FieldValue.serverTimestamp(), lastEvent: event.id }, { merge: true });
      // The business number: held 30 days after a plan ends, kept if they come back.
      const tRef = db().doc(`textingAccounts/${org}`);
      const hold = PL.numberHoldPatch((await tRef.get()).data() || null, PL.planState(null, { ...patch }));
      if (hold) await tRef.set(hold, { merge: true });
      // The app reads its plan from the business record (workspace plan.*).
      await db().doc(`orgs/${org}`).set({ plan: { tier: 'crew', status: patch.status === 'canceled' ? 'canceled' : patch.status } }, { merge: true });
      logger.info('billingWebhook: plan', { org, status: patch.status });
      return res.status(200).send('subscription');
    }
    if (event.type === 'invoice.created') {
      const r = await adjustInvoice(obj);
      return res.status(200).send('invoice: ' + r);
    }
    if (event.type === 'checkout.session.completed' && meta.kind === 'crew') {
      const org = ORG_RE.test(String(meta.org || '')) ? meta.org : null;
      const customer = String((obj.customer && obj.customer.id) || obj.customer || '');
      if (org && customer) await billingRef(org).set({ customerId: customer }, { merge: true });
      return res.status(200).send('checkout');
    }
    return res.status(200).send('ignored');
  } catch (e) {
    logger.error('billingWebhook failed', { type: event.type, err: e.message });
    return res.status(500).send('error');
  }
});
