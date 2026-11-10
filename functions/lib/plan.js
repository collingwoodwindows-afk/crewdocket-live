// The pure half of plans and billing. No Firebase and no network, so all of it
// runs under plain node in test/plan.test.cjs.
//
// THE MODEL (docs: the CrewDocket business model page)
//   trial   every new business, 30 days from sign-up (orgs/{org}.trialEndsAt,
//           written by createOrg), once extendable by 30 days if nothing was sent
//   free    after the trial: the filing cabinet (records kept and printable on
//           crewdocket.com/files); the app's connected features stop
//   crew    the one paid plan: $49/mo or $490/yr (founding: $29/mo for life),
//           the whole crew, the business number and texting included
//
//   billing/{org}  { tier: 'crew', status, priceId, customerId, subscriptionId,
//                    periodEnd (ms), cancelAtPeriodEnd, founding }  server-written
//
// Texting on crew: one-to-one and automatic texts are unlimited under fair use.
// Bulk sends (campaigns) are 2¢ a text, billed on the next invoice. Past
// FAIR_USE_ALERT segments a month the team is told; past FAIR_USE_STOP sending
// pauses until the team looks (abuse backstop, not a plan limit).
//
// Quiet months: if a paying business finished fewer than QUIET_JOBS jobs in a
// billing period, that period's bill is brought down to QUIET_PRICE_CENTS.
//
// Plans are off until the PLANS_ON parameter is 'true'.

'use strict';

const DAY = 24 * 60 * 60 * 1000;
const TRIAL_DAYS = 30;
const EXTENSION_DAYS = 30;
const QUIET_JOBS = 5;
const QUIET_PRICE_CENTS = 500;
const BULK_CENTS_PER_SEGMENT = 2;
const FAIR_USE_ALERT = 3000;
const FAIR_USE_STOP = 6000;

/** Stripe subscription statuses that keep the paid plan on. past_due keeps it while Stripe retries the card. */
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
 * @param {object|null} org      orgs/{org} (trialEndsAt, trialExtended)
 * @param {object|null} billing  billing/{org}
 * @returns {{ tier: 'free'|'trial'|'crew', paid: boolean, trialEndsAt: number, daysLeft: number }}
 */
function planState(org, billing, now = Date.now()) {
  const b = billing || {};
  const o = org || {};
  const trialEndsAt = ms(o.trialEndsAt);
  if (b.tier === 'crew' && PAID_STATUSES.has(String(b.status))) {
    const end = ms(b.periodEnd);
    // Cancelled at period end: stays paid until the period runs out.
    if (!(b.status === 'active' && b.cancelAtPeriodEnd && end && end <= now)) {
      return { tier: 'crew', paid: true, trialEndsAt, daysLeft: 0 };
    }
  }
  if (trialEndsAt > now) return { tier: 'trial', paid: false, trialEndsAt, daysLeft: Math.ceil((trialEndsAt - now) / DAY) };
  return { tier: 'free', paid: false, trialEndsAt, daysLeft: 0 };
}

/** What the app's connected features may do on this plan. The filing cabinet is never gated. */
function entitlements(state) {
  const t = state && state.tier;
  const app = t === 'crew' || t === 'trial';
  return {
    app,                         // schedule, crew logins, sending links, reminders
    texting: t === 'crew',       // a business number is set up the day they subscribe, not in the trial
    files: true                  // records: always readable and printable
  };
}

/**
 * The trial extension: once, only while the trial is running or just ended
 * (within 14 days), and only if the business has not sent anything yet.
 * @returns {{ ok: boolean, reason?: string, trialEndsAt?: string }}
 */
function trialExtension(org, { sentCount = 0, now = Date.now() } = {}) {
  const o = org || {};
  if (o.trialExtended === true) return { ok: false, reason: 'already-extended' };
  if (Number(sentCount) > 0) return { ok: false, reason: 'already-sending' };
  const end = ms(o.trialEndsAt);
  if (!end) return { ok: false, reason: 'no-trial' };
  if (now - end > 14 * DAY) return { ok: false, reason: 'too-late' };
  const from = Math.max(end, now);
  return { ok: true, trialEndsAt: new Date(from + EXTENSION_DAYS * DAY).toISOString() };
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

/** Segments used this month, sent and received (Twilio charges for both). */
function monthlyUsed(usage) {
  const u = usage || {};
  return Math.max(0, (Number(u.segmentsOut) || 0) + (Number(u.segmentsIn) || 0));
}

/**
 * May one more text go out?
 * @returns {{ allowed: boolean, reason: string, used: number, alert: boolean }}
 */
function sendAllowed({ state, usage, body, handAllowed = false }) {
  const used = monthlyUsed(usage);
  if (handAllowed) return { allowed: true, reason: 'allowed-by-team', used, alert: false };
  if (!state || state.tier !== 'crew') return { allowed: false, reason: state && state.tier === 'trial' ? 'trial-no-number' : 'free-plan', used, alert: false };
  const next = used + estimateSegments(body);
  if (next > FAIR_USE_STOP) return { allowed: false, reason: 'fair-use-review', used, alert: true };
  return { allowed: true, reason: 'crew', used, alert: next > FAIR_USE_ALERT && used <= FAIR_USE_ALERT };
}

/** Cents to add to the next bill for bulk (campaign) texts last period. */
function bulkCents(campaignSegments) {
  const n = Math.max(0, Math.floor(Number(campaignSegments) || 0));
  return n * BULK_CENTS_PER_SEGMENT;
}

/**
 * The quiet-month credit for a new subscription invoice: brings the plan line
 * down to QUIET_PRICE_CENTS when fewer than QUIET_JOBS jobs were finished.
 * @param {number} planCents  the subscription amount on the invoice (monthly plans only)
 * @param {number} jobsDone   jobs finished in the period the invoice covers
 * @returns {number} a negative number of cents, or 0
 */
function quietCreditCents(planCents, jobsDone) {
  const p = Math.round(Number(planCents) || 0);
  if (p <= QUIET_PRICE_CENTS) return 0;
  if ((Number(jobsDone) || 0) >= QUIET_JOBS) return 0;
  return -(p - QUIET_PRICE_CENTS);
}

/** CrewDocket's card fee (percent). One rate for every paying business; `basePct` is PLATFORM_FEE_PCT. */
function cardFeePct(basePct = 1) {
  const n = Number(basePct);
  return Number.isFinite(n) && n >= 0 && n <= 10 ? n : 1;
}

/** What a Stripe subscription object writes onto billing/{org}. */
function subscriptionPatch(sub) {
  const s = sub || {};
  const item = s.items && Array.isArray(s.items.data) ? s.items.data[0] : null;
  const periodEnd = Number(s.current_period_end || (item && item.current_period_end)) || 0;
  return {
    tier: 'crew',
    status: String(s.status || 'incomplete'),
    subscriptionId: String(s.id || ''),
    customerId: String((s.customer && s.customer.id) || s.customer || ''),
    priceId: String((item && item.price && item.price.id) || ''),
    interval: String((item && item.price && item.price.recurring && item.price.recurring.interval) || ''),
    periodEnd: periodEnd ? periodEnd * 1000 : 0,
    cancelAtPeriodEnd: s.cancel_at_period_end === true
  };
}

const NUMBER_HOLD_DAYS = 30;
/**
 * What the texting account should record when the plan changes: a cancelled
 * plan holds the number NUMBER_HOLD_DAYS, then it is released; coming back in
 * time clears the hold. Returns a patch, or null for no change.
 */
function numberHoldPatch(acct, state, now = Date.now()) {
  const a = acct || {};
  if (!a.number || a.status !== 'active' || a.allowed === true) return null;
  if (state && state.tier === 'crew') return a.releaseAfter ? { releaseAfter: null } : null;
  if (a.releaseAfter) return null;
  return { releaseAfter: new Date(now + NUMBER_HOLD_DAYS * DAY).toISOString() };
}
/** Is this held number due for release? */
function releaseDue(acct, now = Date.now()) {
  const a = acct || {};
  if (!a.releaseAfter || a.status !== 'active' || a.allowed === true || !a.numberSid || !a.subSid) return false;
  return ms(a.releaseAfter) <= now;
}

module.exports = {
  NUMBER_HOLD_DAYS, numberHoldPatch, releaseDue,
  DAY, TRIAL_DAYS, EXTENSION_DAYS, QUIET_JOBS, QUIET_PRICE_CENTS, BULK_CENTS_PER_SEGMENT, FAIR_USE_ALERT, FAIR_USE_STOP,
  planState, entitlements, trialExtension, estimateSegments, monthlyUsed, sendAllowed, bulkCents, quietCreditCents,
  cardFeePct, subscriptionPatch
};
