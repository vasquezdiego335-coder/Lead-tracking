'use strict';
const assert = require('assert');
const { evaluate } = require('../lib/suppression');

let n = 0;
const ok = (name) => { console.log(`ok ${++n} - ${name}`); };
const base = { id: 1, email: 'a@b.com' };

// clean lead may receive promotional
assert.deepStrictEqual(evaluate({ ...base }), { allowed: true, reason: 'eligible' });
ok('clean lead eligible');

// suppression signals block, in priority order
assert.strictEqual(evaluate({ ...base, unsubscribed: true }).reason, 'unsubscribed');
assert.strictEqual(evaluate({ ...base, complained: true }).reason, 'complaint');
assert.strictEqual(evaluate({ ...base, bounced: true }).reason, 'hard_bounce');
assert.strictEqual(evaluate({ ...base, suppressed: true, suppression_reason: 'do_not_contact' }).reason, 'do_not_contact');
ok('unsubscribed/complaint/bounce/suppressed all block');

// invalid email blocks
assert.strictEqual(evaluate({ id: 1, email: 'not-an-email' }).allowed, false);
ok('invalid email blocked');

// booked blocks PROMOTIONAL but not transactional
assert.strictEqual(evaluate({ ...base, booked: true }, { kind: 'promotional' }).reason, 'booked');
assert.strictEqual(evaluate({ ...base, booked: true }, { kind: 'transactional' }).allowed, true);
ok('booked blocks promotional, allows transactional');

// missing lead fails closed
assert.strictEqual(evaluate(null).allowed, false);
ok('null lead fails closed');

console.log(`# suppression: ${n} passed`);
