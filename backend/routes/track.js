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
const config = require('../lib/config');
const { verify } = require('../lib/unsub-token');

// Resolve the lead id from a request: prefer the signed token (?t=), fall back
// to the legacy raw id (?lid=) ONLY when explicitly allowed (default off), since
// raw sequential ids let anyone unsubscribe anyone.
function resolveUnsubLead(req) {
  const t = req.query.t || (req.body && req.body.t);
  if (t) return verify(t);
  const allowLegacy = /^(1|true|yes|on)$/i.test(String(process.env.UNSUB_ALLOW_LEGACY || ''));
  if (allowLegacy && req.query.lid) {
    const n = Number(req.query.lid);
    return Number.isInteger(n) && n > 0 ? n : null;
  }
  return null;
}

// Mark a lead unsubscribed + suppressed; log the event once. Idempotent.
async function doUnsubscribe(leadId) {
  const { rowCount } = await pool.query(
    `UPDATE leads SET unsubscribed = TRUE WHERE id = $1 AND unsubscribed = FALSE`,
    [leadId]
  );
  if (rowCount) {
    await pool
      .query(`INSERT INTO email_events (lead_id, event_type) VALUES ($1, 'unsubscribe')`, [leadId])
      .catch(() => {});
    logger.info('lead unsubscribed', { leadId });
  }
  return rowCount > 0;
}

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

// Human unsubscribe (click in the email footer). Verifies the signed token.
router.get('/unsubscribe', async (req, res) => {
  const leadId = resolveUnsubLead(req);
  try {
    if (leadId) await doUnsubscribe(leadId);
    else logger.info('unsubscribe: no valid token', {});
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

// RFC 8058 one-click unsubscribe: Gmail/Apple POST here directly (no page load).
// Must return 2xx and require no confirmation. Body may carry the token too.
router.post('/unsubscribe', async (req, res) => {
  const leadId = resolveUnsubLead(req);
  try {
    if (leadId) await doUnsubscribe(leadId);
  } catch (err) {
    logger.error('one-click unsubscribe failed', { msg: err.message });
  }
  res.status(200).json({ ok: true });
});

// Only allow http/https redirects to prevent an open-redirect vulnerability.
function safeRedirect(u) {
  try {
    const url = new URL(u);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString();
  } catch (_) { /* fall through */ }
  return config.BOOK_URL || config.SITE_URL;
}

module.exports = router;
