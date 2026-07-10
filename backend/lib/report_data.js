// ============================================================================
//  Weekly report data collection.
//  Pulls everything the report needs for TWO windows (this week vs last week):
//    - leads (volume, device split, top sources, daily series for sparklines)
//    - email engagement from OUR email_events (sent/open/click/error/unsub)
//    - deliverability from the SendGrid Stats API (bounces/spam/blocks/unsub)
//    - a current-pipeline lead-quality snapshot (hot/warm/cold/fresh)
//    - the booking funnel we CAN see (leads -> booked)
//    - optional external sources (QR leads, bookings/approvals/paid) that
//      degrade to null until their DBs are wired in.
//  All DB work is read-only. Missing/optional pieces never throw.
// ============================================================================

const logger = require('./logger');
const { getEmailStats } = require('./sendgrid_stats');

const DAY = 24 * 60 * 60 * 1000;

// Two 7-day windows ending "now": [thisStart, now) and [lastStart, thisStart).
function windows(now = new Date()) {
  const nowMs = now.getTime();
  const thisStart = new Date(nowMs - 7 * DAY);
  const lastStart = new Date(nowMs - 14 * DAY);
  return { now, thisStart, lastStart, thisEnd: now, lastEnd: thisStart };
}

// ── leads ────────────────────────────────────────────────────────────────
async function leadsInWindow(pool, start, end) {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS leads,
            COUNT(*) FILTER (WHERE utm_source IS NOT NULL)::int AS attributed,
            COUNT(*) FILTER (WHERE device = 'mobile')::int  AS mobile,
            COUNT(*) FILTER (WHERE device = 'desktop')::int AS desktop,
            COUNT(*) FILTER (WHERE device = 'tablet')::int  AS tablet
       FROM leads
      WHERE created_at >= $1 AND created_at < $2`,
    [start, end]
  );
  return rows[0];
}

async function topSources(pool, start, end, limit = 3) {
  const { rows } = await pool.query(
    `SELECT COALESCE(NULLIF(utm_source, ''), '(direct)') AS src, COUNT(*)::int AS n
       FROM leads
      WHERE created_at >= $1 AND created_at < $2
      GROUP BY src ORDER BY n DESC LIMIT $3`,
    [start, end, limit]
  );
  return rows;
}

// 7 daily buckets (oldest -> newest), zero-filled, for the sparkline.
async function dailyLeads(pool, now) {
  const { rows } = await pool.query(
    `SELECT COUNT(l.id)::int AS n
       FROM generate_series(
              date_trunc('day', $1::timestamptz) - interval '6 days',
              date_trunc('day', $1::timestamptz),
              interval '1 day') d
       LEFT JOIN leads l
         ON l.created_at >= d AND l.created_at < d + interval '1 day'
      GROUP BY d ORDER BY d`,
    [now]
  );
  return rows.map((r) => r.n);
}

// ── email engagement (our own tracking) ────────────────────────────────────
async function emailInWindow(pool, start, end) {
  const { rows } = await pool.query(
    `SELECT
        COUNT(*) FILTER (WHERE event_type = 'sent')::int  AS sent,
        COUNT(*) FILTER (WHERE event_type = 'open')::int  AS opens,
        COUNT(DISTINCT lead_id) FILTER (WHERE event_type = 'open')::int  AS unique_opens,
        COUNT(*) FILTER (WHERE event_type = 'click')::int AS clicks,
        COUNT(DISTINCT lead_id) FILTER (WHERE event_type = 'click')::int AS unique_clicks,
        COUNT(*) FILTER (WHERE event_type = 'error')::int AS errors,
        COUNT(*) FILTER (WHERE event_type = 'unsubscribe')::int AS unsubscribes
       FROM email_events
      WHERE created_at >= $1 AND created_at < $2`,
    [start, end]
  );
  return rows[0];
}

// ── lead-quality snapshot (current active pipeline) ────────────────────────
async function qualitySnapshot(pool) {
  const { rows } = await pool.query(
    `WITH eng AS (
        SELECT lead_id,
               bool_or(event_type = 'open')  AS opened,
               bool_or(event_type = 'click') AS clicked,
               bool_or(event_type = 'sent')  AS sent
          FROM email_events GROUP BY lead_id)
     SELECT
        COUNT(*) FILTER (WHERE l.booked)::int AS booked,
        COUNT(*) FILTER (WHERE NOT l.booked AND NOT l.unsubscribed AND COALESCE(e.clicked, false))::int AS hot,
        COUNT(*) FILTER (WHERE NOT l.booked AND NOT l.unsubscribed AND COALESCE(e.opened, false) AND NOT COALESCE(e.clicked, false))::int AS warm,
        COUNT(*) FILTER (WHERE NOT l.booked AND NOT l.unsubscribed AND COALESCE(e.sent, false) AND NOT COALESCE(e.opened, false))::int AS cold,
        COUNT(*) FILTER (WHERE NOT l.booked AND NOT l.unsubscribed AND NOT COALESCE(e.sent, false))::int AS fresh,
        COUNT(*) FILTER (WHERE l.unsubscribed)::int AS unsubscribed
       FROM leads l LEFT JOIN eng e ON e.lead_id = l.id`
  );
  return rows[0];
}

// ── funnel we can see: leads -> booked ─────────────────────────────────────
async function funnel(pool, start, end) {
  const all = (await pool.query('SELECT * FROM lead_funnel')).rows[0] || {};
  const wk = (await pool.query(
    `SELECT COUNT(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int AS leads,
            COUNT(*) FILTER (WHERE booked_at  >= $1 AND booked_at  < $2)::int AS booked
       FROM leads`,
    [start, end]
  )).rows[0];
  return {
    total_leads: Number(all.total_leads) || 0,
    booked_leads: Number(all.booked_leads) || 0,
    week_leads: wk.leads,
    week_booked: wk.booked,
  };
}

// ── OPTIONAL external sources (degrade to null until wired) ─────────────────
// QR leads live in the marketing-tracker DB; bookings/approvals/paid live in
// the WMIWCI-API DB. Point these env vars at those DBs to light the sections
// up. Until then the report clearly shows "—  (not connected)".
async function externalSources() {
  const qr = { configured: false, leads: null };
  const bookings = { configured: false, bookings: null, approvals: null, paid: null, revenue_cents: null };

  // Example wiring (uncomment + install the query for your schema):
  // if (process.env.TRACKER_DATABASE_URL) { qr = await queryTracker(); }
  // if (process.env.BOOKINGS_DATABASE_URL) { bookings = await queryBookings(); }

  if (process.env.TRACKER_DATABASE_URL || process.env.BOOKINGS_DATABASE_URL) {
    logger.info('report: external DB url(s) present but query not wired — see report_data.externalSources()');
  }
  return { qr, bookings };
}

/**
 * Collect the full report dataset.
 * @param {{pool: import('pg').Pool, now?: Date}} opts
 */
async function collectReportData({ pool, now = new Date() }) {
  const w = windows(now);

  const [
    leadsThis, leadsLast, sources, spark,
    emailThis, emailLast, quality, funnelData,
    sgThis, sgLast, external,
  ] = await Promise.all([
    leadsInWindow(pool, w.thisStart, w.thisEnd),
    leadsInWindow(pool, w.lastStart, w.lastEnd),
    topSources(pool, w.thisStart, w.thisEnd),
    dailyLeads(pool, w.now),
    emailInWindow(pool, w.thisStart, w.thisEnd),
    emailInWindow(pool, w.lastStart, w.lastEnd),
    qualitySnapshot(pool),
    funnel(pool, w.thisStart, w.thisEnd),
    getEmailStats(w.thisStart, w.thisEnd),
    getEmailStats(w.lastStart, w.lastEnd),
    externalSources(),
  ]);

  return {
    range: { thisStart: w.thisStart, thisEnd: w.thisEnd, lastStart: w.lastStart, lastEnd: w.lastEnd },
    leads: { this: leadsThis, last: leadsLast, sources, daily: spark },
    email: { this: emailThis, last: emailLast, sgThis, sgLast },
    quality,
    funnel: funnelData,
    external,
  };
}

module.exports = { collectReportData, windows, __private: {
  leadsInWindow, emailInWindow, qualitySnapshot, funnel, dailyLeads, topSources,
} };
