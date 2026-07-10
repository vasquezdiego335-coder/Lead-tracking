// ============================================================================
//  Email tracking endpoints:
//    GET /api/track/open        -> 1x1 pixel, logs an "open"
//    GET /api/track/click       -> logs a "click", then 302 to the real URL
//    GET /api/track/unsubscribe -> marks the lead unsubscribed, shows a page
//  All fail soft: a tracking error must never break the user's experience.
// ============================================================================

const express = require('express');
const router = express.Router();

const { pool } = require('../db');
const logger = require('../lib/logger');

// Transparent 1x1 GIF.
const PIXEL = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

router.get('/open', async (req, res) => {
  const { lid, e } = req.query;
  try {
    if (lid) {
      await pool.query(
        `INSERT INTO email_events (lead_id, email_number, event_type, user_agent)
         VALUES ($1, $2, 'open', $3)`,
        [lid, e || null, (req.get('user-agent') || '').slice(0, 500)]
      );
    }
  } catch (err) {
    logger.error('open track failed', { msg: err.message });
  }
  res.set('Content-Type', 'image/gif');
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.send(PIXEL);
});

router.get('/click', async (req, res) => {
  const { lid, e, u } = req.query;
  try {
    if (lid) {
      await pool.query(
        `INSERT INTO email_events (lead_id, email_number, event_type, url)
         VALUES ($1, $2, 'click', $3)`,
        [lid, e || null, (u || '').slice(0, 1024)]
      );
    }
  } catch (err) {
    logger.error('click track failed', { msg: err.message });
  }
  res.redirect(302, safeRedirect(u));
});

router.get('/unsubscribe', async (req, res) => {
  const { lid } = req.query;
  try {
    if (lid) {
      const { rowCount } = await pool.query(
        `UPDATE leads SET unsubscribed = TRUE WHERE id = $1 AND unsubscribed = FALSE`,
        [lid]
      );
      // Log an 'unsubscribe' event only on the FIRST unsubscribe, so the weekly
      // report can count unsubscribes-per-week without inflating on repeat clicks.
      if (rowCount) {
        await pool
          .query(`INSERT INTO email_events (lead_id, event_type) VALUES ($1, 'unsubscribe')`, [lid])
          .catch(() => {});
        logger.info('lead unsubscribed', { leadId: lid });
      }
    }
  } catch (err) {
    logger.error('unsubscribe failed', { msg: err.message });
  }
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Unsubscribed</title></head>
<body style="font-family:Arial,Helvetica,sans-serif;font-size:18px;color:#1b1b1b;max-width:520px;margin:60px auto;padding:0 20px;text-align:center;line-height:1.6;">
<h1 style="font-size:26px;">You're unsubscribed</h1>
<p>You won't receive any more follow-up emails from us. If this was a mistake, just reply to any earlier email and we'll add you back.</p>
</body></html>`);
});

// Only allow http/https redirects to prevent an open-redirect vulnerability.
function safeRedirect(u) {
  try {
    const url = new URL(u);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString();
  } catch (_) { /* fall through */ }
  return process.env.BOOK_URL || 'https://your-site.com';
}

module.exports = router;
