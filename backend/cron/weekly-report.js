// ============================================================================
//  WEEKLY ANALYTICS REPORT CRON (run on Railway once per week)
//  - Queries Postgres (leads + email_events) for this week vs last week
//  - Queries the SendGrid Stats API for deliverability (bounces/unsub/etc.)
//  - Builds the ADHD-friendly, brand-colored Discord embed report
//  - Posts it to DISCORD_WEBHOOK_URL (or a bot channel)
//
//  Local run:   npm run report:weekly
//               npm run report:weekly -- --dry     (build + print JSON, no send)
//               npm run report:weekly -- --mock    (send SAMPLE data — preview)
//  Railway:     new service, start command `npm run report:weekly`,
//               cron schedule `0 15 * * 1` (Mondays 15:00 UTC).
// ============================================================================

require('dotenv').config();

const logger = require('../lib/logger');
const { collectReportData } = require('../lib/report_data');
const { buildEmbeds } = require('../lib/report_embeds');
const { sendReport } = require('../lib/discord');

const DRY = process.argv.includes('--dry');
const MOCK = process.argv.includes('--mock');

// Sample dataset so you can preview the embed layout with no real week of data.
function mockData() {
  const mk = (leads, sent, opens, clicks) => ({ leads, sent, opens, clicks, errors: 0, unsubscribes: 0, attributed: Math.round(leads * 0.8), mobile: Math.round(leads * 0.7), desktop: Math.round(leads * 0.25), tablet: Math.round(leads * 0.05), unique_opens: opens, unique_clicks: clicks });
  const sg = (delivered, opens, clicks, bounces, unsub) => ({ ok: true, delivered, opens, clicks, bounces, unsubscribes: unsub, spam_reports: 0, blocks: 1, requests: delivered + bounces, unique_opens: opens, unique_clicks: clicks, invalid_emails: 0 });
  const now = new Date();
  return {
    range: { thisStart: new Date(now - 7 * 864e5), thisEnd: now, lastStart: new Date(now - 14 * 864e5), lastEnd: new Date(now - 7 * 864e5) },
    leads: { this: mk(42, 40, 21, 6), last: mk(33, 30, 14, 4), sources: [{ src: 'google', n: 18 }, { src: '(direct)', n: 12 }, { src: 'facebook', n: 8 }], daily: [3, 5, 4, 8, 6, 9, 7] },
    email: { this: mk(42, 40, 21, 6), last: mk(33, 30, 14, 4), sgThis: sg(39, 21, 6, 1, 2), sgLast: sg(29, 14, 4, 1, 1) },
    quality: { booked: 3, hot: 6, warm: 9, cold: 12, fresh: 8, unsubscribed: 2 },
    funnel: { total_leads: 118, booked_leads: 9, week_leads: 42, week_booked: 3 },
    external: { qr: { configured: false, leads: null }, bookings: { configured: false, bookings: null, approvals: null, paid: null, revenue_cents: null } },
  };
}

async function run() {
  const started = Date.now();
  logger.info('weekly report cron START', { dry: DRY, mock: MOCK });

  let pool;
  try {
    let data;
    if (MOCK) {
      data = mockData();
    } else {
      ({ pool } = require('../db'));
      data = await collectReportData({ pool });
    }

    const embeds = buildEmbeds(data);

    if (DRY) {
      // Print the exact payload we WOULD post — handy for design review.
      console.log(JSON.stringify({ embeds }, null, 2));
      logger.info('weekly report cron DONE (dry run — nothing sent)', { embeds: embeds.length });
      return;
    }

    const result = await sendReport({ embeds });
    if (!result.ok) process.exitCode = 1;
    logger.info('weekly report cron DONE', { ...result, ms: Date.now() - started });
  } catch (e) {
    logger.error('weekly report cron FATAL', { msg: e.message, stack: e.stack });
    process.exitCode = 1;
  } finally {
    if (pool) await pool.end().catch(() => {});
  }
}

run();
