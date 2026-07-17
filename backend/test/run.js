'use strict';
// Tiny offline test runner (no DB, no network). `npm test`.
const files = ['./unsub-token.test.js', './suppression.test.js', './config.test.js'];
let failed = 0;
for (const f of files) {
  try {
    require(f);
  } catch (e) {
    failed += 1;
    console.error(`FAIL ${f}: ${e.message}`);
  }
}
if (failed) {
  console.error(`\n${failed} test file(s) failed`);
  process.exit(1);
}
console.log('\nAll test files passed');
