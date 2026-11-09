// node test/starter.test.cjs — a free-tool hand-off becomes the new business's first customer and finished job.
'use strict';
const assert = require('node:assert/strict');
const O = require('../lib/orgs.js');

const base = { businessName: 'Northshore Eaves', email: 'sam.lee@example.com', password: 'longenough1', trade: 'gutters' };
const NOW = Date.UTC(2026, 10, 8, 15);

// No starter: sign-up unchanged.
let v = O.validateSignup(base).value;
assert.equal(v.starter, null);
assert.equal(O.planOrg({ orgId: 'o1', uid: 'u1', value: v, now: NOW }).writes.length, 6);

// A full starter.
v = O.validateSignup({ ...base, starter: {
  client: { name: '  Gil Ferraro ', address: '4 Hume St', phone: '(705) 555-0123', email: 'GIL@example.com' },
  work: { service: 'Eavestrough cleaning, full house', total: 340, notes: '1 × Eavestrough cleaning $340.00' }
} }).value;
assert.equal(v.starter.client.name, 'Gil Ferraro');
assert.equal(v.starter.client.email, 'gil@example.com');
const writes = O.planOrg({ orgId: 'o1', uid: 'u1', value: v, now: NOW }).writes;
const byPath = Object.fromEntries(writes);
const client = byPath['orgs/o1/clients/1'];
const job = byPath['orgs/o1/jobs/1'];
assert.ok(client && job, 'customer and job written');
assert.equal(client._phone, '+17055550123');
assert.equal(client.phoneE164, '+17055550123');
assert.equal(job.clientId, 1);
assert.equal(job.status, 'done');
assert.equal(job.payStatus, 'unpaid');
assert.equal(job.invoiceNum, null);
assert.equal(job.total, 340);
assert.equal(job.date, '2026-11-08');

// The same keys the app's own sample rows carry (demo seed), so its screens read them.
const SEED_CLIENT_KEYS = ['id','name','phone','phoneE164','email','address','service','type','soldBy','notes','total','lastServiceDate','lastInvoiceNum','lastInvoicePayStatus','lastInvoicePayMethod','createdAt'];
const SEED_JOB_KEYS = ['id','clientId','date','time','dur','durMin','service','cleaner','total','status','soldBy','payStatus','payMethod','paid','paidAt','cashCollector','cleanerPayout','cleanerPctApplied','rating','notes','completionNotes','invoiceNum','sortOrder','createdAt','createdBy','lastEditedAt','lastEditedBy'];
for (const k of SEED_CLIENT_KEYS) assert.ok(k in client, 'client.' + k);
for (const k of SEED_JOB_KEYS) assert.ok(k in job, 'job.' + k);

// Customer only, when the work is missing or bad.
v = O.validateSignup({ ...base, starter: { client: { name: 'Ana' }, work: { service: 'x', total: 'lots' } } }).value;
assert.equal(v.starter.work, null);
assert.equal(O.starterWrites('o1', v.starter, { now: NOW }).length, 1);

// Junk is dropped, never refused.
for (const junk of [null, 'x', [], { client: { name: 'A' } }, { client: 5 }, { work: { service: 's', total: 5 } }]) {
  const r = O.validateSignup({ ...base, starter: junk });
  assert.ok(r.value, 'still signs up');
  assert.equal(r.value.starter, null);
}
// Too-big totals are dropped.
assert.equal(O.cleanStarter({ client: { name: 'Bo Li' }, work: { service: 's', total: 1e9 } }).work, null);

console.log('starter: all checks passed');
