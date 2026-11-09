// node test/plan.test.cjs — the plan rules in lib/plan.js.
'use strict';
const assert = require('node:assert/strict');
const P = require('../lib/plan.js');

const NOW = Date.UTC(2026, 10, 8, 12);
const D = P.DAY;
let n = 0;
const t = (name, fn) => { fn(); n++; };

t('no billing record is free', () => {
  assert.equal(P.planState(null, NOW).tier, 'free');
  assert.equal(P.planState({}, NOW).trialUsed, false);
});
t('an active subscription is pro', () => {
  const s = P.planState({ tier: 'pro', status: 'active', periodEnd: NOW + 20 * D }, NOW);
  assert.equal(s.tier, 'pro'); assert.equal(s.paid, true);
});
t('past_due stays pro while Stripe retries', () => {
  assert.equal(P.planState({ tier: 'pro', status: 'past_due', periodEnd: NOW - D }, NOW).tier, 'pro');
});
t('canceled or unpaid falls back to free', () => {
  assert.equal(P.planState({ tier: 'pro', status: 'canceled' }, NOW).tier, 'free');
  assert.equal(P.planState({ tier: 'pro', status: 'unpaid' }, NOW).tier, 'free');
});
t('cancel at period end keeps pro until the end, then free', () => {
  const b = { tier: 'pro', status: 'active', cancelAtPeriodEnd: true, periodEnd: NOW + 3 * D };
  assert.equal(P.planState(b, NOW).tier, 'pro');
  assert.equal(P.planState(b, NOW + 4 * D).tier, 'free');
});
t('a running trial counts down, then ends', () => {
  const b = { trialEndsAt: NOW + 3.5 * D, trialUsed: true };
  const s = P.planState(b, NOW);
  assert.equal(s.tier, 'trial'); assert.equal(s.daysLeft, 4);
  assert.equal(P.planState(b, NOW + 4 * D).tier, 'free');
  assert.equal(P.planState(b, NOW + 4 * D).trialUsed, true);
});
t('trial starts once, 14 days, never for pro', () => {
  const p = P.trialStartPatch({}, NOW);
  assert.equal(p.trialEndsAt, NOW + 14 * D); assert.equal(p.trialUsed, true);
  assert.equal(P.trialStartPatch({ trialUsed: true }, NOW), null);
  assert.equal(P.trialStartPatch({ trialEndsAt: NOW - D }, NOW), null);
  assert.equal(P.trialStartPatch({ tier: 'pro', status: 'active' }, NOW), null);
});
t('allowance: free 0, trial 150, pro 750, plus this month\'s packs only', () => {
  const pro = { tier: 'pro' };
  assert.equal(P.monthlyAllowance({ tier: 'free' }, {}, 'month-2026-11'), 0);
  assert.equal(P.monthlyAllowance({ tier: 'trial' }, {}, 'month-2026-11'), 150);
  assert.equal(P.monthlyAllowance(pro, { packs: { 'month-2026-11': 500, 'month-2026-10': 500 } }, 'month-2026-11'), 1250);
  assert.equal(P.monthlyAllowance(pro, { packs: { 'month-2026-11': -5 } }, 'month-2026-11'), 750);
});
t('used counts sent and received', () => {
  assert.equal(P.monthlyUsed({ segmentsOut: 300, segmentsIn: 120 }), 420);
  assert.equal(P.monthlyUsed(null), 0);
});
t('segment estimate: GSM 160/153, Unicode 70/67', () => {
  assert.equal(P.estimateSegments('a'.repeat(160)), 1);
  assert.equal(P.estimateSegments('a'.repeat(161)), 2);
  assert.equal(P.estimateSegments('Thanks! 👍'), 1);
  assert.equal(P.estimateSegments('é'.repeat(100) + '👍'), 2);
  assert.equal(P.estimateSegments(''), 1);
});
t('send gate', () => {
  const m = 'month-2026-11';
  assert.equal(P.sendAllowed({ state: { tier: 'free' }, usage: {}, monthKey: m, body: 'hi' }).reason, 'free-plan');
  assert.equal(P.sendAllowed({ state: { tier: 'pro' }, usage: { segmentsOut: 749 }, monthKey: m, body: 'hi' }).allowed, true);
  const over = P.sendAllowed({ state: { tier: 'pro' }, usage: { segmentsOut: 700, segmentsIn: 50 }, monthKey: m, body: 'hi' });
  assert.equal(over.allowed, false); assert.equal(over.reason, 'month-allowance');
  assert.equal(P.sendAllowed({ state: { tier: 'trial' }, usage: { segmentsOut: 150 }, monthKey: m, body: 'hi' }).reason, 'trial-allowance');
  assert.equal(P.sendAllowed({ state: { tier: 'free' }, usage: { segmentsOut: 9999 }, monthKey: m, body: 'hi', handAllowed: true }).allowed, true);
});
t('card fee by plan', () => {
  assert.equal(P.cardFeePct({ tier: 'free' }, 1), 1);
  assert.equal(P.cardFeePct({ tier: 'trial' }, 1), 1);
  assert.equal(P.cardFeePct({ tier: 'pro' }, 1), 0.5);
  assert.equal(P.cardFeePct({ tier: 'pro' }, 0.25), 0.25);
  assert.equal(P.cardFeePct({ tier: 'free' }, 'x'), 1);
});
t('subscription patch reads the Stripe object', () => {
  const p = P.subscriptionPatch({ id: 'sub_1', status: 'active', customer: 'cus_1', cancel_at_period_end: false,
    items: { data: [{ price: { id: 'price_pro_m' }, current_period_end: 1800000000 }] } });
  assert.deepEqual(p, { tier: 'pro', status: 'active', subscriptionId: 'sub_1', customerId: 'cus_1', priceId: 'price_pro_m', periodEnd: 1800000000000, cancelAtPeriodEnd: false });
  assert.equal(P.subscriptionPatch({ customer: { id: 'cus_2' }, current_period_end: 5 }).periodEnd, 5000);
});
console.log(`plan: ${n} checks passed`);
