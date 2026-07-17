// One-shot: apply every migrations/*.sql in filename order.
//   npm run db:migrate
// Migrations are ADDITIVE + IDEMPOTENT (IF NOT EXISTS), so re-running is safe.
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { pool } = require('../db');
const logger = require('../lib/logger');

async function main() {
  const dir = path.join(__dirname, '..', 'migrations');
  if (!fs.existsSync(dir)) {
    logger.info('no migrations/ directory — nothing to do');
    return;
  }
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    try {
      await pool.query(sql);
      logger.info('migration applied', { file: f });
    } catch (e) {
      logger.error('migration failed', { file: f, msg: e.message });
      process.exitCode = 1;
      break;
    }
  }
}

main().finally(() => pool.end().catch(() => {}));
