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

  try {
    const { rows } = await pool.query(
      `SELECT id, email, followup_stage
         FROM leads
        WHERE booked = FALSE
          AND unsubscribed = FALSE
          AND followup_stage < $1
          AND (last_emailed_at IS NULL
               OR last_emailed_at <= NOW() - ($2::int * INTERVAL '1 day'))
        ORDER BY id`,
      [MAX_STAGE, GAP_DAYS]
    );

    logger.info('leads due for follow-up', { count: rows.length });

    for (const lead of rows) {
      const nextStage = Math.min((lead.followup_stage || 0) + 1, MAX_STAGE);
      const result = await sendStage(lead, nextStage);
      if (result.ok) sent += 1;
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
      ms: Date.now() - started,
    });
    await pool.end().catch(() => {});
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

run();
