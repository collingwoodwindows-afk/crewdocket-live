// CrewDocket's own billing — the Pro plan and text packs, on the PLATFORM
// Stripe account (not a business's connected account; see stripe-fns.js).
//
//   billingStatus     callable (any member)  the plan, trial clock and this month's texts
//   billingCheckout   callable (owner) { interval: 'month'|'year', founding?: true }
//   billingPack       callable (owner) { pack: 'texts-500' }
//   billingPortal     callable (owner)  Stripe's page to change card, switch or cancel
//   billingWebhook    POST from Stripe (platform endpoint): writes billing/{org}
//
// Rules live in lib/plan.js. Nothing is charged until Sam creates the prices
// and sets them here. Setup (Sam, one time):
//   1. Stripe → Products: "CrewDocket Pro" with prices in CAD: $39/month,
//      $390/year, and $29/month (founding crews). Set their ids:
//      PRO_PRICE_MONTH, PRO_PRICE_YEAR, FOUNDING_PRICE_MONTH (functions params).
//   2. Settings → Billing → Customer portal: allow card updates, cancel, switching
//      between the monthly and yearly prices.
//   3. Developers → Webhooks → Add endpoint, "Events on your account":
//      https://us-central1-crewdocket.cloudfunctions.net/billingWebhook
//      events: checkout.session.completed, customer.subscription.created,
//      customer.subscription.updated, customer.subscription.deleted
//      firebase functions:secrets:set BILLING_WEBHOOK_SECRET  (whsec_…)
//   4. Set PLANS_ON=true when the app's Plan screen ships, then redeploy.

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
const FOUNDING_LIMIT = defineString('FOUNDING_LIMIT', { default: '100' });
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

exports.billingStatus = onCall(async (request) => {
  const me = requireMember(request);
  const mk = monthKey();
  const [b, u] = await Promise.all([billingRef(me.org).get(), db().doc(`orgs/${me.org}/usage/${mk}`).get()]);
  const billing = b.data() || null;
  const state = PL.planState(billing);
  const owner = me.role === 'owner';
  return {
    ok: true, plansOn: String(PLANS_ON.value()) === 'true',
    tier: state.tier, daysLeft: state.daysLeft, trialUsed: state.trialUsed,
    used: PL.monthlyUsed(u.data() || null), allowance: PL.monthlyAllowance(state, billing, mk),
    // Billing details only for the owner.
    ...(owner && billing ? { status: billing.status || null, periodEnd: billing.periodEnd || 0, cancelAtPeriodEnd: billing.cancelAtPeriodEnd === true, founding: billing.founding === true } : {})
  };
});

exports.billingCheckout = onCall({ secrets: [STRIPE_SECRET_KEY] }, async (request) => {
  const me = requireOwner(request);
  const interval = request.data?.interval === 'year' ? 'year' : 'month';
  const wantFounding = request.data?.founding === true && interval === 'month';
  const billing = (await billingRef(me.org).get()).data() || null;
  if (PL.planState(billing).tier === 'pro') throw new HttpsError('already-exists', 'already-pro');

  let priceId = interval === 'year' ? price(PRO_PRICE_YEAR) : price(PRO_PRICE_MONTH);
  let founding = false;
  if (wantFounding && price(FOUNDING_PRICE_MONTH)) {
    // The founding price is for the first FOUNDING_LIMIT businesses that subscribe on it.
    const taken = (await db().collection('billing').where('founding', '==', true).count().get()).data().count;
    if (taken < (Number(FOUNDING_LIMIT.value()) || 100)) { priceId = price(FOUNDING_PRICE_MONTH); founding = true; }
  }
  if (!priceId) throw new HttpsError('unavailable', 'not-configured');

  const session = await stripe().createCheckoutSession({
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    client_reference_id: me.org,
    ...(billing && billing.customerId ? { customer: billing.customerId } : { customer_email: request.auth.token.email || undefined }),
    subscription_data: { metadata: { org: me.org, founding: founding ? 'true' : 'false' } },
    metadata: { org: me.org, kind: 'pro' },
    allow_promotion_codes: true,
    success_url: settingsUrl('upgraded=1'),
    cancel_url: settingsUrl()
  }, `pro-${me.org}-${interval}-${founding ? 'f' : 's'}-${new Date().toISOString().slice(0, 13)}`);
  return { ok: true, url: session.url, founding };
});

exports.billingPack = onCall({ secrets: [STRIPE_SECRET_KEY] }, async (request) => {
  const me = requireOwner(request);
  const key = String(request.data?.pack || '');
  const pack = PL.PACKS[key];
  if (!pack) throw new HttpsError('invalid-argument', 'unknown-pack');
  const billing = (await billingRef(me.org).get()).data() || null;
  if (PL.planState(billing).tier !== 'pro') throw new HttpsError('failed-precondition', 'pro-only');
  const session = await stripe().createCheckoutSession({
    mode: 'payment',
    line_items: [{ quantity: 1, price_data: { currency: 'cad', unit_amount: pack.cents, product_data: { name: `${pack.segments} more texts this month` } } }],
    client_reference_id: me.org,
    ...(billing.customerId ? { customer: billing.customerId } : {}),
    metadata: { org: me.org, kind: 'pack', pack: key, month: monthKey() },
    success_url: settingsUrl('pack=1'),
    cancel_url: settingsUrl()
  });
  return { ok: true, url: session.url };
});

exports.billingPortal = onCall({ secrets: [STRIPE_SECRET_KEY] }, async (request) => {
  const me = requireOwner(request);
  const billing = (await billingRef(me.org).get()).data() || {};
  if (!billing.customerId) throw new HttpsError('failed-precondition', 'no-subscription');
  const s = await stripe().createPortalSession({ customer: billing.customerId, returnUrl: settingsUrl() });
  return { ok: true, url: s.url };
});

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
      logger.info('billingWebhook: plan', { org, status: patch.status });
      return res.status(200).send('subscription');
    }
    if (event.type === 'checkout.session.completed' && meta.kind === 'pack' && obj.payment_status === 'paid') {
      const org = ORG_RE.test(String(meta.org || '')) ? meta.org : null;
      const pack = PL.PACKS[String(meta.pack || '')];
      const month = /^month-\d{4}-\d{2}$/.test(String(meta.month || '')) ? meta.month : null;
      if (!org || !pack || !month) return res.status(200).send('pack: incomplete');
      // One credit per checkout session, however often Stripe retries.
      const mark = db().doc(`billing/${org}/events/${obj.id}`);
      await db().runTransaction(async (tx) => {
        if ((await tx.get(mark)).exists) return;
        tx.set(mark, { kind: 'pack', pack: meta.pack, month, at: FieldValue.serverTimestamp() });
        tx.set(billingRef(org), { packs: { [month]: FieldValue.increment(pack.segments) } }, { merge: true });
      });
      return res.status(200).send('pack');
    }
    if (event.type === 'checkout.session.completed' && meta.kind === 'pro') {
      // The subscription events carry the plan; keep the customer id early so the portal works at once.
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
