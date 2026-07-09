// PostgreSQL connection pool (Railway).
// Railway exposes the connection string as DATABASE_URL automatically when you
// add a PostgreSQL plugin and reference it from this service.

const { Pool } = require('pg');
const logger = require('./lib/logger');

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  logger.error('DATABASE_URL is not set — the API cannot reach the database.');
}

// Railway's *internal* connection (…railway.internal) needs no SSL; the *public*
// connection does. rejectUnauthorized:false covers both. Set PGSSL=disable to
// force it off (e.g. a local Postgres).
const ssl =
  process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false };

const pool = new Pool({
  connectionString,
  ssl,
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => logger.error('Unexpected PG pool error', err));

module.exports = { pool };
