'use strict';
const assert = require('assert');
const path = require('path');

// Load config fresh with a controlled env (config reads env at require time).
function loadConfig(env) {
  const p = require.resolve('../lib/config');
  delete require.cache[p];
  const saved = {};
  for (const k of Object.keys(env)) { saved[k] = process.env[k]; process.env[k] = env[k]; }
  const cfg = require('../lib/config');
  for (const k of Object.keys(env)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  return cfg;
}

let n = 0;
const ok = (name) => { console.log(`ok ${++n} - ${name}`); };

// default: active, no window → valid
let c = loadConfig({ DISCOUNT_ACTIVE: 'true', DISCOUNT_CODE: 'MOVE10', DISCOUNT_PERCENT: '10', DISCOUNT_EXPIRES_AT: '', DISCOUNT_STARTS_AT: '' });
assert.strictEqual(c.discountIsValid(new Date('2026-07-17')), true);
assert.deepStrictEqual(c.discountForRender(new Date('2026-07-17')), { code: 'MOVE10', percent: 10 });
ok('active no-window discount valid');

// expired → invalid, render null
c = loadConfig({ DISCOUNT_ACTIVE: 'true', DISCOUNT_EXPIRES_AT: '2026-01-01' });
assert.strictEqual(c.discountIsValid(new Date('2026-07-17')), false);
assert.strictEqual(c.discountForRender(new Date('2026-07-17')), null);
ok('expired discount invalid + renders null');

// not yet started → invalid
c = loadConfig({ DISCOUNT_ACTIVE: 'true', DISCOUNT_STARTS_AT: '2026-12-01', DISCOUNT_EXPIRES_AT: '' });
assert.strictEqual(c.discountIsValid(new Date('2026-07-17')), false);
ok('not-yet-started discount invalid');

// disabled → invalid
c = loadConfig({ DISCOUNT_ACTIVE: 'false', DISCOUNT_EXPIRES_AT: '', DISCOUNT_STARTS_AT: '' });
assert.strictEqual(c.discountIsValid(new Date('2026-07-17')), false);
ok('disabled discount invalid');

// retired slogan must never be the brand default
c = loadConfig({ BRAND_NAME: '' });
assert.ok(!/we move it/i.test(c.BRAND_NAME), 'brand name is not the retired slogan');
assert.ok(!/we move it/i.test(c.FROM), 'FROM is not the retired slogan');
ok('no retired slogan in brand/from');

// warnings surface missing postal address
c = loadConfig({ COMPANY_POSTAL_ADDRESS: '' });
assert.ok(c.configWarnings().some((w) => /POSTAL/i.test(w)), 'postal-address warning present');
ok('config warnings flag missing postal address');

console.log(`# config: ${n} passed`);
