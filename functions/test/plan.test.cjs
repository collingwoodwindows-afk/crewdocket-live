// node test/plan.test.cjs — the plan rules in lib/plan.js.
'use strict';
const assert = require('node:assert/strict');
const P = require('../lib/plan.js');

const NOW = Date.UTC(2026, 10, 8, 12);
const D = P.DAY;
const iso = (t) => new Date(t).toISOString();
let n = 0;
const t = (name, fn) => { fn(); n++; };

t('a new business is on the trial, then free', () => {
  const org = { trialEndsAt: iso(NOW + 29.5 * D) };
  const s = P.planState(org, null, NOW);
  assert.equal(s.tier, 'trial'); assert.equal(s.daysLeft, 30);
  assert.equal(P.planState(org, null, NOW + 31 * D).tier, 'free');
  assert.equal(P.planState(null, null, NOW).tier, 'free');
});
t('a live subscription is the paid plan, whatever the trial says', () => {
  const b = { tier: 'crew', status: 'active', periodEnd: NOW + 20 * D };
  assert.equal(P.planState({ trialEndsAt: iso(NOW - 40 * D) }, b, NOW).tier, 'crew');
  assert.equal(P.planState(null, { tier: 'crew', status: 'past_due' }, NOW).tier, 'crew');
});
t('cancelled or unpaid falls back to free', () => {
  assert.equal(P.planState(null, { tier: 'crew', status: 'canceled' }, NOW).tier, 'free');
  assert.equal(P.planState(null, { tier: 'crew', status: 'unpaid' }, NOW).tier, 'free');
  const b = { tier: 'crew', status: 'active', cancelAtPeriodEnd: true, periodEnd: NOW + 3 * D };
  assert.equal(P.planState(null, b, NOW).tier, 'crew');
  assert.equal(P.planState(null, b, NOW + 4 * D).tier, 'free');
});
t('what each plan switches on', () => {
  assert.deepEqual(P.entitlements({ tier: 'trial' }), { app: true, texting: false, files: true });
  assert.deepEqual(P.entitlements({ tier: 'crew' }), { app: true, texting: true, files: true });
  assert.deepEqual(P.entitlements({ tier: 'free' }), { app: false, texting: false, files: true });
});
t('trial extension: once, only if nothing was sent, not long after', () => {
  const org = { trialEndsAt: iso(NOW + 5 * D) };
  const r = P.trialExtension(org, { sentCount: 0, now: NOW });
  assert.equal(r.ok, true); assert.equal(r.trialEndsAt, iso(NOW + 35 * D));
  assert.equal(P.trialExtension({ ...org, trialExtended: true }, { now: NOW }).reason, 'already-extended');
  assert.equal(P.trialExtension(org, { sentCount: 2, now: NOW }).reason, 'already-sending');
  assert.equal(P.trialExtension({ trialEndsAt: iso(NOW - 20 * D) }, { now: NOW }).reason, 'too-late');
  assert.equal(P.trialExtension({ trialEndsAt: iso(NOW - 3 * D) }, { now: NOW }).trialEndsAt, iso(NOW + 30 * D));
  assert.equal(P.trialExtension({}, { now: NOW }).reason, 'no-trial');
});
t('texting: paid only; unlimited under fair use; alert once; backstop', () => {
  assert.equal(P.sendAllowed({ state: { tier: 'free' }, usage: {}, body: 'hi' }).reason, 'free-plan');
  assert.equal(P.sendAllowed({ state: { tier: 'trial' }, usage: {}, body: 'hi' }).reason, 'trial-no-number');
  assert.equal(P.sendAllowed({ state: { tier: 'crew' }, usage: { segmentsOut: 2500, segmentsIn: 400 }, body: 'hi' }).allowed, true);
  const alert = P.sendAllowed({ state: { tier: 'crew' }, usage: { segmentsOut: 3000 }, body: 'hi' });
  assert.equal(alert.allowed, true); assert.equal(alert.alert, true);
  assert.equal(P.sendAllowed({ state: { tier: 'crew' }, usage: { segmentsOut: 3001 }, body: 'hi' }).alert, false);
  assert.equal(P.sendAllowed({ state: { tier: 'crew' }, usage: { segmentsOut: 6000 }, body: 'hi' }).reason, 'fair-use-review');
  assert.equal(P.sendAllowed({ state: { tier: 'free' }, usage: {}, body: 'hi', handAllowed: true }).allowed, true);
});
t('segment estimate: GSM 160/153, Unicode 70/67', () => {
  assert.equal(P.estimateSegments('a'.repeat(160)), 1);
  assert.equal(P.estimateSegments('a'.repeat(161)), 2);
  assert.equal(P.estimateSegments('Thanks! 👍'), 1);
  assert.equal(P.estimateSegments(''), 1);
});
t('bulk texts are 2¢ each', () => {
  assert.equal(P.bulkCents(312), 624);
  assert.equal(P.bulkCents(-4), 0);
  assert.equal(P.bulkCents('x'), 0);
});
t('quiet month brings the plan line to $5', () => {
  assert.equal(P.quietCreditCents(4900, 2), -4400);
  assert.equal(P.quietCreditCents(4900, 0), -4400);
  assert.equal(P.quietCreditCents(2900, 4), -2400);
  assert.equal(P.quietCreditCents(4900, 5), 0);
  assert.equal(P.quietCreditCents(500, 0), 0);
});
t('card fee is one rate', () => {
  assert.equal(P.cardFeePct(1), 1);
  assert.equal(P.cardFeePct('x'), 1);
  assert.equal(P.cardFeePct(0.75), 0.75);
});
t('subscription patch reads the Stripe object', () => {
  const p = P.subscriptionPatch({ id: 'sub_1', status: 'active', customer: 'cus_1', cancel_at_period_end: false,
    items: { data: [{ price: { id: 'price_m', recurring: { interval: 'month' } }, current_period_end: 1800000000 }] } });
  assert.deepEqual(p, { tier: 'crew', status: 'active', subscriptionId: 'sub_1', customerId: 'cus_1', priceId: 'price_m', interval: 'month', periodEnd: 1800000000000, cancelAtPeriodEnd: false });
});
t('a cancelled plan holds the number 30 days, coming back clears it', () => {
  const acct = { number: '+17055550101', status: 'active', subSid: 'AC1', numberSid: 'PN1' };
  const hold = P.numberHoldPatch(acct, { tier: 'free' }, NOW);
  assert.equal(hold.releaseAfter, iso(NOW + 30 * D));
  assert.equal(P.numberHoldPatch({ ...acct, releaseAfter: hold.releaseAfter }, { tier: 'free' }, NOW), null, 'hold set once');
  assert.deepEqual(P.numberHoldPatch({ ...acct, releaseAfter: hold.releaseAfter }, { tier: 'crew' }, NOW), { releaseAfter: null });
  assert.equal(P.numberHoldPatch({ ...acct, allowed: true }, { tier: 'free' }, NOW), null, 'early access is never released');
  assert.equal(P.numberHoldPatch({ status: 'active' }, { tier: 'free' }, NOW), null, 'no number, nothing to hold');
  assert.equal(P.releaseDue({ ...acct, releaseAfter: iso(NOW - D) }, NOW), true);
  assert.equal(P.releaseDue({ ...acct, releaseAfter: iso(NOW + D) }, NOW), false);
  assert.equal(P.releaseDue({ ...acct, releaseAfter: iso(NOW - D), allowed: true }, NOW), false);
  assert.equal(P.releaseDue({ ...acct, releaseAfter: iso(NOW - D), status: 'released' }, NOW), false);
});
console.log(`plan: ${n} checks passed`);
