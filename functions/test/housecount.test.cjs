// node test/housecount.test.cjs — the photo count's answer handling.
'use strict';
const assert = require('node:assert/strict');
const HC = require('../lib/housecount.js');

const raw = {
  photos: [
    { shows: 'front of a two-storey house', usable: true, ground: 4, second: 5, third: 0, large: 1, skylights: 0 },
    { shows: 'back of the house <b>', usable: true, ground: 3, second: 4, third: 1, large: 2, skylights: 1 },
    { shows: 'a dog', usable: false, ground: 9, second: 9, third: 9, large: 9, skylights: 9 }
  ],
  storeys: 2,
  notes: ['The left side is hidden by a tree.', '', 'x'.repeat(400), 'a', 'b', 'c']
};
const t = HC.tally(raw, 3);
assert.deepEqual(t.totals, { ground: 7, second: 9, third: 1, large: 3, skylights: 1, windows: 20 });
assert.equal(t.usable, 2);
assert.equal(t.photos[2].ground, 0, 'an unusable photo counts nothing');
assert.equal(t.photos[1].shows, 'back of the house b', 'no markup passes through');
assert.equal(t.storeys, 2);
assert.equal(t.notes.length, 4);
assert.ok(t.notes[1].length <= 200);

// Never more photos than were sent, silly numbers clamped, junk survives.
assert.equal(HC.tally(raw, 1).photos.length, 1);
assert.equal(HC.tally({ photos: [{ usable: true, ground: 5000, second: -3, third: 'x', large: 2.6, skylights: null }], storeys: 9, notes: 'no' }, 1).totals.ground, HC.MAX_PER_FIELD);
const odd = HC.tally({ photos: [{ usable: true, ground: 5000, second: -3, third: 'x', large: 2.6, skylights: null }], storeys: 9, notes: 'no' }, 1);
assert.deepEqual([odd.totals.second, odd.totals.third, odd.totals.large, odd.storeys, odd.notes.length], [0, 0, 3, 3, 0]);
assert.deepEqual(HC.tally(null, 2).totals.windows, 0);
assert.equal(HC.tally({ photos: [], storeys: 0 }, 2).storeys, 1);

// The schema is what structured outputs needs: closed objects, everything required.
assert.equal(HC.SCHEMA.additionalProperties, false);
assert.deepEqual(HC.SCHEMA.properties.photos.items.required.slice(2), HC.FIELDS);
assert.match(HC.userText(1), /^One photo/); assert.match(HC.userText(3), /^3 photos/);
console.log('housecount: all checks passed');
