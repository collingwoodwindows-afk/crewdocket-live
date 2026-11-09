// The pure half of plans and billing: which plan a business is on, how many
// texts its plan includes this month, the trial clock, and the card fee for
// its plan. No Firebase and no network, so all of it runs under plain node in
// test/plan.test.cjs.
//
// THE MODEL (server-only writes)
//   billing/{org}   { tier: 'pro', status, priceId, customerId, subscriptionId,
//                     periodEnd (ms), cancelAtPeriodEnd, trialEndsAt (ms),
//                     trialUsed: true, packs: { 'month-2026-11': 500 } }
//   orgs/{org}/usage/month-YYYY-MM  { segmentsOut, segmentsIn, ... } (texting-fns)
//
// Plans are off until the PLANS_ON parameter is 'true'. While off, nothing
// here is consulted and texting behaves exactly as before (early access).
// Businesses the team allowed by hand (textingAccounts/{org}.allowed) keep
// texting with no monthly allowance even after plans switch on.

'use strict';

const DAY = 24 * 60 * 60 * 1000;

const PLANS = Object.freeze({
  free:  Object.freeze({ tier: 'free',  segments: 0,   cardFeePct: 1 }),
  trial: Object.freeze({ tier: 'trial', segments: 150, cardFeePct: 1, days: 14 }),
  pro:   Object.freeze({ tier: 'pro',   segments: 750, cardFeePct: 0.5 })
});

/** Text packs a business may buy: segments for cents (CAD). */
const PACKS = Object.freeze({ 'texts-500': Object.freeze({ segments: 500, cents: 1500 }) });

/** Stripe subscription statuses that keep Pro on. past_due keeps it on while Stripe retries the card. */
const PAID_STATUSES = new Set(['active', 'trialing', 'past_due']);

const ms = (v) => {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v.toMillis === 'function') return v.toMillis();
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Which plan a business is on right now.
 * @param {object|null} billing  billing/{org}
 * @param {number} now
 * @returns {{ tier: 'free'|'trial'|'pro', paid: boolean, trialEndsAt: number, daysLeft: number, trialUsed: boolean }}
 */
function planState(billing, now = Date.now()) {
  const b = billing || {};
  const trialEndsAt = ms(b.trialEndsAt);
  const trialUsed = b.trialUsed === true || trialEndsAt > 0;
  if (b.tier === 'pro' && PAID_STATUSES.has(String(b.status))) {
    const end = ms(b.periodEnd);
    // A cancelled-at-period-end subscription stays Pro until the period runs out.
    if (!end || end > now || b.status !== 'active' || !b.cancelAtPeriodEnd) {
      return { tier: 'pro', paid: true, trialEndsAt, daysLeft: 0, trialUsed };
    }
  }
  if (trialEndsAt > now) {
    return { tier: 'trial', paid: false, trialEndsAt, daysLeft: Math.ceil((trialEndsAt - now) / DAY), trialUsed: true };
  }
  return { tier: 'free', paid: false, trialEndsAt, daysLeft: 0, trialUsed };
}

/** Text segments this business may use this month: the plan's, plus packs bought for this month. */
function monthlyAllowance(state, billing, monthKey) {
  const base = (PLANS[state && state.tier] || PLANS.free).segments;
  const packs = billing && billing.packs && Number(billing.packs[monthKey]);
  return base + (Number.isFinite(packs) && packs > 0 ? Math.floor(packs) : 0);
}

/** Segments used this month, sent and received (Twilio charges for both). */
function monthlyUsed(usage) {
  const u = usage || {};
  const n = (Number(u.segmentsOut) || 0) + (Number(u.segmentsIn) || 0);
  return Math.max(0, n);
}

/** Roughly how many segments a text body takes before Twilio says (GSM 160/153, Unicode 70/67). */
function estimateSegments(body) {
  const s = String(body || '');
  if (!s) return 1;
  // eslint-disable-next-line no-control-regex
  const gsm = /^[\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¤¡ÄÖÑÜ§¿äöñüà€]*$/.test(s);
  const single = gsm ? 160 : 70, multi = gsm ? 153 : 67;
  return s.length <= single ? 1 : Math.ceil(s.length / multi);
}

/**
 * May one more text go out under the plan?
 * @returns {{ allowed: boolean, reason: string, used: number, allowance: number }}
 */
function sendAllowed({ state, billing, usage, monthKey, body, handAllowed = false }) {
  const used = monthlyUsed(usage);
  if (handAllowed) return { allowed: true, reason: 'allowed-by-team', used, allowance: Infinity };
  const allowance = monthlyAllowance(state, billing, monthKey);
  if (!state || state.tier === 'free') return { allowed: false, reason: 'free-plan', used, allowance };
  if (used + estimateSegments(body) > allowance) {
    return { allowed: false, reason: state.tier === 'trial' ? 'trial-allowance' : 'month-allowance', used, allowance };
  }
  return { allowed: true, reason: state.tier, used, allowance };
}

/** The trial starts the first time a business claims a number, once. Returns the patch, or null. */
function trialStartPatch(billing, now = Date.now()) {
  const b = billing || {};
  if (b.trialUsed === true || ms(b.trialEndsAt) > 0) return null;
  if (planState(b, now).tier === 'pro') return null;
  return { trialEndsAt: now + PLANS.trial.days * DAY, trialUsed: true, trialStartedAt: now };
}

/** CrewDocket's card fee (percent) for this business's plan. `basePct` is the PLATFORM_FEE_PCT setting. */
function cardFeePct(state, basePct = PLANS.free.cardFeePct) {
  const base = Number.isFinite(Number(basePct)) ? Number(basePct) : PLANS.free.cardFeePct;
  return state && state.tier === 'pro' ? Math.min(base, PLANS.pro.cardFeePct) : base;
}

/** What a Stripe subscription object writes onto billing/{org}. */
function subscriptionPatch(sub) {
  const s = sub || {};
  const item = s.items && Array.isArray(s.items.data) ? s.items.data[0] : null;
  const periodEnd = Number(s.current_period_end || (item && item.current_period_end)) || 0;
  return {
    tier: 'pro',
    status: String(s.status || 'incomplete'),
    subscriptionId: String(s.id || ''),
    customerId: String((s.customer && s.customer.id) || s.customer || ''),
    priceId: String((item && item.price && item.price.id) || ''),
    periodEnd: periodEnd ? periodEnd * 1000 : 0,
    cancelAtPeriodEnd: s.cancel_at_period_end === true
  };
}

module.exports = {
  PLANS, PACKS, DAY,
  planState, monthlyAllowance, monthlyUsed, estimateSegments, sendAllowed,
  trialStartPatch, cardFeePct, subscriptionPatch
};
