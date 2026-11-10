// node test/toolfill.test.cjs — the "type it like a text" input and answer checks.
'use strict';
const assert = require('node:assert/strict');
const TF = require('../lib/toolfill.js');

assert.deepEqual(TF.input({ tool: 'invoice', text: '  did rosalie 24 windows at 6.50  ' }), { tool: 'invoice', text: 'did rosalie 24 windows at 6.50' });
assert.equal(TF.input({ tool: 'payroll', text: 'whatever this is' }).error, 'bad-tool');
assert.equal(TF.input({ tool: 'constructor', text: 'whatever this is' }).error, 'bad-tool');
assert.equal(TF.input({ tool: 'quote', text: 'hi' }).error, 'too-short');
assert.equal(TF.input({ tool: 'quote', text: 'x'.repeat(TF.MAX_TEXT + 1) }).error, 'too-long');
assert.equal(TF.input(null).error, 'bad-tool');

const inv = TF.clean('invoice', {
  customer: ' Rosalie  Mbeki ', address: '12 Bell Hill Road', phone: '', email: '',
  lines: [{ desc: 'Window cleaning · inside and out', qty: 24, price: 6.5 }, { desc: 'Screen cleaning', qty: 12, price: 2 }, { desc: '<script>', qty: -1, price: 'lots' }, { desc: '', qty: 1, price: 0 }],
  discount: '10 %', paid: 100, note: '', missing: ['No price for the tracks.', '', 'a', 'b', 'c']
});
assert.equal(inv.customer, 'Rosalie Mbeki');
assert.equal(inv.lines.length, 3);
assert.deepEqual(inv.lines[0], { desc: 'Window cleaning · inside and out', qty: 24, price: 6.5 });
assert.deepEqual(inv.lines[2], { desc: 'script', qty: 1, price: 0 }, 'markup stripped, bad numbers neutralised');
assert.equal(inv.discount, '10%');
assert.equal(inv.paid, 100);
assert.equal(inv.missing.length, 3);
assert.equal(TF.clean('invoice', { discount: 'half off!!' }).discount, '');
assert.equal(TF.clean('invoice', { paid: -50 }).paid, 0);
assert.equal(TF.hasContent('invoice', TF.clean('invoice', {})), false);
assert.equal(TF.hasContent('invoice', inv), true);

const q = TF.clean('quote', {
  customer: 'Marguerite Han', address: '', phone: '', email: '',
  packages: [{ name: 'Outside', price: 240, included: ['All windows, outside'] }, { name: 'Inside and out', price: 395, included: ['All windows, both sides', '', 'x'.repeat(200)] },
    { name: 'The works', price: 520, included: 'everything' }, { name: 'Fourth', price: 600, included: [] }, { name: 'Fifth', price: 700, included: [] }],
  extras: [{ name: 'Eavestrough cleaning', price: 160 }, { name: '', price: 0 }],
  deposit_pct: 25.4, note: '', missing: []
});
assert.equal(q.packages.length, 4, 'four packages at most');
assert.equal(q.packages[1].included.length, 2);
assert.ok(q.packages[1].included[1].length <= 80);
assert.deepEqual(q.packages[2].included, []);
assert.equal(q.extras.length, 1);
assert.equal(q.deposit_pct, 25);
assert.equal(TF.clean('quote', { deposit_pct: 400 }).deposit_pct, 0);
assert.equal(TF.hasContent('quote', TF.clean('quote', null)), false);

// Structured outputs needs closed objects with every field required.
for (const s of Object.values(TF.SCHEMAS)) {
  assert.equal(s.additionalProperties, false);
  assert.deepEqual(s.required, Object.keys(s.properties));
}
assert.match(TF.SYSTEMS.invoice, /Never make up a price/);
assert.match(TF.SYSTEMS.quote, /Never make up a price/);
console.log('toolfill: all checks passed');
