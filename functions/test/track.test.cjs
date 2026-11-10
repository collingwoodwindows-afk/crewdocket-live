// node test/track.test.cjs — what the site's counter accepts.
'use strict';
const assert = require('node:assert/strict');
const T = require('../lib/track.js');

assert.equal(T.pathKey('/'), 'home');
assert.equal(T.pathKey('/invoice-maker'), 'invoice-maker');
assert.equal(T.pathKey('/invoice-maker.html?x=1#y'), 'invoice-maker');
assert.equal(T.pathKey('/help/sales-tax'), 'help--sales-tax');
assert.equal(T.pathKey('/a/b/c'), '');
assert.equal(T.pathKey('/Evil Path'), '');
assert.equal(T.pathKey('/__proto__'), '');

assert.deepEqual(T.parse('{"e":"view","p":"/quote-maker"}'), { e: 'view', p: 'quote-maker', r: '' });
assert.deepEqual(T.parse('{"e":"start_free","p":"/","r":"site-hero"}'), { e: 'start_free', p: 'home', r: 'site-hero' });
assert.equal(T.parse('{"e":"start_free","p":"/","r":"https://evil"}').r, '');
assert.equal(T.parse('{"e":"drop_table","p":"/"}'), null);
assert.equal(T.parse('not json'), null);
assert.equal(T.parse('{"e":"view","p":"/' + 'a'.repeat(500) + '"}'), null);
assert.equal(T.parse(''), null);

const inc = { inc: 1 };
assert.deepEqual(T.patch({ e: 'view', p: 'home', r: '' }, inc), { events: { view: inc }, paths: { home: { view: inc } } });
assert.deepEqual(T.patch({ e: 'start_free', p: 'home', r: 'site-hero' }, inc).refs, { 'site-hero': inc });
assert.equal(T.dayKey(Date.UTC(2026, 10, 9, 3)), 'day-2026-11-09');
console.log('track: all checks passed');
