'use strict';
const assert = require('assert');

process.env.UNSUB_SECRET = 'test-secret-A';
const { sign, verify } = require('../lib/unsub-token');

let n = 0;
const ok = (name) => { console.log(`ok ${++n} - ${name}`); };

// round-trip
const token = sign(42);
assert.strictEqual(verify(token), 42, 'round-trip returns the lead id');
ok('sign/verify round-trip');

// string id round-trip
assert.strictEqual(verify(sign('7')), 7, 'string id verifies to number');
ok('string id round-trip');

// tampered payload fails closed
const [idPart, mac] = token.split('.');
const forged = Buffer.from('99').toString('base64').replace(/=+$/, '') + '.' + mac;
assert.strictEqual(verify(forged), null, 'tampered id is rejected');
ok('tampered id rejected');

// garbage fails closed
assert.strictEqual(verify('not-a-token'), null, 'garbage rejected');
assert.strictEqual(verify(''), null, 'empty rejected');
assert.strictEqual(verify(null), null, 'null rejected');
ok('garbage/empty/null rejected');

// a token signed under a DIFFERENT secret must not verify
const good = sign(5);
process.env.UNSUB_SECRET = 'test-secret-B';
assert.strictEqual(verify(good), null, 'wrong-secret token rejected');
process.env.UNSUB_SECRET = 'test-secret-A';
ok('wrong-secret token rejected');

console.log(`# unsub-token: ${n} passed`);
