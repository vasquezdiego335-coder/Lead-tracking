// ============================================================================
//  SendGrid Global Stats — authoritative email deliverability numbers.
//  We track our OWN opens/clicks (email_events), but bounces / spam reports /
//  blocks / account-level unsubscribes only exist on SendGrid's side. This
//  pulls them via the v3 Stats API for a date window and SUMS the days.
//
//  Docs: GET https://api.sendgrid.com/v3/stats?start_date=&end_date=&aggregated_by=day
//  Fails SOFT: no key / network error / bad response -> returns nulls, and the
//  report renders those cells as "—" instead of crashing the cron.
// ============================================================================

const logger = require('./logger');

const API = 'https://api.sendgrid.com/v3/stats';

// YYYY-MM-DD in UTC (the format the Stats API expects).
function ymd(date) {
  return new Date(date).toISOString().slice(0, 10);
}

const EMPTY = {
  requests: null, delivered: null, opens: null, unique_opens: null,
  clicks: null, unique_clicks: null, bounces: null, spam_reports: null,
  unsubscribes: null, blocks: null, invalid_emails: null, ok: false,
};

/**
 * Summed email metrics between two dates (inclusive of start day).
 * @param {Date|string} startDate
 * @param {Date|string} endDate
 * @returns {Promise<typeof EMPTY>}
 */
async function getEmailStats(startDate, endDate) {
  const key = process.env.SENDGRID_API_KEY;
  if (!key) {
    logger.error('sendgrid stats: SENDGRID_API_KEY missing — email metrics unavailable');
    return { ...EMPTY };
  }

  const url = `${API}?start_date=${ymd(startDate)}&end_date=${ymd(endDate)}&aggregated_by=day`;

  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    });
    if (!resp.ok) {
      logger.error('sendgrid stats: non-200', { status: resp.status });
      return { ...EMPTY };
    }
    const days = await resp.json(); // [{date, stats:[{metrics:{...}}]}, ...]

    const sum = { ...EMPTY, ok: true };
    for (const k of Object.keys(EMPTY)) if (k !== 'ok') sum[k] = 0;

    for (const day of Array.isArray(days) ? days : []) {
      for (const block of day.stats || []) {
        const m = block.metrics || {};
        sum.requests      += m.requests      || 0;
        sum.delivered     += m.delivered     || 0;
        sum.opens         += m.opens         || 0;
        sum.unique_opens  += m.unique_opens  || 0;
        sum.clicks        += m.clicks        || 0;
        sum.unique_clicks += m.unique_clicks || 0;
        sum.bounces       += m.bounces       || 0;
        sum.spam_reports  += m.spam_reports  || 0;
        sum.unsubscribes  += m.unsubscribes  || 0;
        sum.blocks        += m.blocks        || 0;
        sum.invalid_emails += m.invalid_emails || 0;
      }
    }
    return sum;
  } catch (e) {
    logger.error('sendgrid stats: fetch failed', { msg: e.message });
    return { ...EMPTY };
  }
}

module.exports = { getEmailStats };
