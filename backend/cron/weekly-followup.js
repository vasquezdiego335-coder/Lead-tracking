// ============================================================================
//  WEEKLY FOLLOW-UP CRON  (run on Railway once per week)
//  - Finds leads who have NOT booked and are NOT unsubscribed
//  - Whose last email was >= FOLLOWUP_GAP_DAYS ago (default 7)
//  - Sends the next email in the sequence (advances stage 1->2->3->4)
//  - Stops at stage 4; booked/unsubscribed leads are never emailed
//  - Logs a summary and exits (Railway cron runs this as a one-shot process)
//
//  Local run:   npm run cron:weekly
//  Railway:     set this service's start command to `npm run cron:weekly`
//               and a cron schedule of `0 14 * * 1` (Mondays 14:00 UTC).
// ============================================================================

require('dotenv').config();

const { pool } = require('../db');
const logger = require('../lib/logger');
const { sendStage, MAX_STAGE } = require('../lib/campaign');

const GAP_DAYS = Number(process.env.FOLLOWUP_GAP_DAYS || 7);
const THROTTLE_MS = Number(process.env.SEND_THROTTLE_MS || 250); // be gentle on SMTP limits

async function run() {
  const started = Date.now();
  logger.info('weekly follow-up cron START', { gapDays: GAP_DAYS, maxStage: MAX_STAGE });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  try {
    const rows = await dueLeads();

    logger.info('leads due for follow-up', { count: rows.length });

    for (const lead of rows) {
      const nextStage = Math.min((lead.followup_stage || 0) + 1, MAX_STAGE);
      const result = await sendStage(lead, nextStage);
      // A duplicate (idempotent no-op) counts as sent; a suppressed lead is
      // skipped (not a failure); a real send error is a failure.
      if (result.ok) sent += 1;
      else if (result.skipped) skipped += 1;
      else failed += 1;

      // Small pause so we don't trip SMTP rate limits on large lists.
      if (THROTTLE_MS > 0) await sleep(THROTTLE_MS);
    }
  } catch (e) {
    logger.error('cron FATAL', { msg: e.message });
    process.exitCode = 1;
  } finally {
    logger.info('weekly follow-up cron DONE', {
      sent,
      failed,
      skipped,
      ms: Date.now() - started,
    });
    await pool.end().catch(() => {});
  }
}

// Leads due for the next drip email. Filters suppression in SQL (defense in
// depth — campaign.js also guards); falls back to the base filter on a
// pre-migration DB that lacks the suppression columns.
async function dueLeads() {
  const full = `SELECT id, email, followup_stage
                  FROM leads
                 WHERE booked = FALSE AND unsubscribed = FALSE
                   AND suppressed = FALSE AND bounced = FALSE AND complained = FALSE
                   AND followup_stage < $1
                   AND (last_emailed_at IS NULL
                        OR last_emailed_at <= NOW() - ($2::int * INTERVAL '1 day'))
                 ORDER BY id`;
  const base = `SELECT id, email, followup_stage
                  FROM leads
                 WHERE booked = FALSE AND unsubscribed = FALSE
                   AND followup_stage < $1
                   AND (last_emailed_at IS NULL
                        OR last_emailed_at <= NOW() - ($2::int * INTERVAL '1 day'))
                 ORDER BY id`;
  try {
    const { rows } = await pool.query(full, [MAX_STAGE, GAP_DAYS]);
    return rows;
  } catch (e) {
    if (/column .* does not exist/i.test(e.message)) {
      logger.warn('suppression columns missing — run npm run db:migrate', {});
      const { rows } = await pool.query(base, [MAX_STAGE, GAP_DAYS]);
      return rows;
    }
    throw e;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

run();
