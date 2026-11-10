// node test/importread.test.cjs — reading customers out of photos or pasted text.
'use strict';
const assert = require('node:assert/strict');
const IR = require('../lib/importread.js');

assert.equal(IR.phone('705 555 0147'), '(705) 555-0147');
assert.equal(IR.phone('1-705-555-0147'), '(705) 555-0147');
assert.equal(IR.phone('555-0147'), '555-0147');
assert.equal(IR.phone('705-44'), '', 'a partial number is not a number');
assert.equal(IR.phone(''), '');
assert.equal(IR.email(' Rosalie@Example.com '), 'rosalie@example.com');
assert.equal(IR.email('rosalie at example'), '');

assert.equal(IR.input({ text: 'hi' }, 0).error, 'nothing');
assert.equal(IR.input({}, 2).text, '');
assert.equal(IR.input({ text: 'x'.repeat(IR.MAX_TEXT + 1) }, 0).error, 'too-long');
assert.equal(IR.input({ text: 'Rosalie Mbeki 705 555 0147' }, 0).text, 'Rosalie Mbeki 705 555 0147');

const t = IR.tidy({
  customers: [
    { name: 'Rosalie Mbeki', phone: '7055550147', email: '', address: '12 Bell Hill Road', notes: 'In and out twice a year, $320.', unsure: '' },
    { name: 'rosalie mbeki', phone: '(705) 555-0147', email: 'R@Example.com', address: '', notes: 'Dog in yard.', unsure: '' },
    { name: 'Gil Ferraro', phone: '705-44', email: '', address: '4 Hume St', notes: '', unsure: 'phone smudged after 705-44' },
    { name: '<b>', phone: '', email: '', address: '', notes: '', unsure: '' },
    { name: 'Gil Ferraro', phone: '', email: '', address: '90 Oak Ave', notes: '', unsure: '' },
    null
  ],
  unreadable: 2.4, comment: 'The bottom of page two is cut off.'
});
assert.equal(t.customers.length, 3, 'same name + phone merges; same name at another address stays separate; junk dropped');
assert.equal(t.customers[0].email, 'r@example.com');
assert.equal(t.customers[0].notes, 'In and out twice a year, $320. Dog in yard.');
assert.equal(t.customers[1].phone, '', 'a smudged number is left blank');
assert.equal(t.customers[1].unsure, 'phone smudged after 705-44');
assert.equal(t.customers[2].address, '90 Oak Ave');
assert.equal(t.unreadable, 2);
assert.equal(IR.tidy(null).customers.length, 0);
assert.equal(IR.tidy({ customers: Array.from({ length: 400 }, (_, i) => ({ name: 'Person ' + i, phone: '', email: '', address: i + ' Main St', notes: '', unsure: '' })) }).customers.length, IR.MAX_CUSTOMERS);

assert.equal(IR.SCHEMA.additionalProperties, false);
assert.deepEqual(IR.SCHEMA.properties.customers.items.required, ['name', 'phone', 'email', 'address', 'notes', 'unsure']);
assert.match(IR.SYSTEM, /Never guess a digit/);
assert.match(IR.userText({ photos: 2, hasText: true }), /^2 photos .* pasted/);
console.log('importread: all checks passed');
