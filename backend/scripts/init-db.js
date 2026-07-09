// One-shot: apply schema.sql to the database in DATABASE_URL.
//   npm run db:init
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { pool } = require('../db');
const logger = require('../lib/logger');

async function main() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
  try {
    await pool.query(sql);
    logger.info('schema applied OK');
  } catch (e) {
    logger.error('schema apply failed', { msg: e.message });
    process.exitCode = 1;
  } finally {
    await pool.end().catch(() => {});
  }
}

main();
