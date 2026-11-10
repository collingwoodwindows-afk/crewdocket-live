// node test/help.test.cjs — the HELP keyword and its reply.
'use strict';
const assert = require('node:assert/strict');
const T = require('../lib/texting.js');
assert.equal(T.isHelpKeyword('HELP'), true);
assert.equal(T.isHelpKeyword(' help. '), true);
assert.equal(T.isHelpKeyword('Info'), true);
assert.equal(T.isHelpKeyword('can you help me thursday'), false);
assert.equal(T.isHelpKeyword(''), false);
const m = T.helpReplyText('Ridgeline Windows', '(705) 555-0110');
assert.match(m, /^Ridgeline Windows: /);
assert.match(m, /Reply STOP/);
assert.ok(m.length <= 160, 'one segment');
assert.equal(T.helpReplyText('', '').startsWith('This business:'), true);
assert.ok(!/Call/.test(T.helpReplyText('A', '')), 'no phone, no call line');
console.log('help: all checks passed');
