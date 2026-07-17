// ============================================================================
//  SendGrid Event Webhook  —  POST /api/webhooks/sendgrid
//  ---------------------------------------------------------------------------
//  The missing bounce/complaint feedback loop. SendGrid POSTs delivery events
//  here; we turn hard bounces / spam complaints / unsubscribes into suppression
//  so we never email a dead or complaining address again.
//
//  SIGNATURE: verified with the ECDSA public key in SENDGRID_WEBHOOK_PUBLIC_KEY
//  (Settings → Mail Settings → Signed Event Webhook). If the key is unset the
//  request is processed but logged UNVERIFIED — set the key before production.
//  Mounted with a RAW body parser (server.js) because verification needs the
//  exact bytes SendGrid signed.
// ============================================================================

'use strict';

const express = require('express');
const crypto = require('crypto');
const router = express.Router();

const { pool } = require('../db');
const logger = require('../lib/logger');
const suppression = require('../lib/suppression');

const SIG_HEADER = 'x-twilio-email-event-webhook-signature';
const TS_HEADER = 'x-twilio-email-event-webhook-timestamp';

// Verify SendGrid's ECDSA signature over (timestamp + rawBody).
function verifySignature(req, rawBody) {
  const pub = process.env.SENDGRID_WEBHOOK_PUBLIC_KEY;
  if (!pub) return { verified: false, reason: 'no_key' };
  try {
    const signature = req.get(SIG_HEADER);
    const timestamp = req.get(TS_HEADER);
    if (!signature || !timestamp) return { verified: false, reason: 'missing_headers' };
    const key = crypto.createPublicKey({
      key: Buffer.from(pub, 'base64'),
      format: 'der',
      type: 'spki',
    });
    const ok = crypto.verify(
      'sha256',
      Buffer.concat([Buffer.from(timestamp), Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody)]),
      key,
      Buffer.from(signature, 'base64')
    );
    return { verified: ok, reason: ok ? 'ok' : 'bad_signature' };
  } catch (e) {
    return { verified: false, reason: 'verify_error:' + e.message };
  }
}

// SendGrid event → our suppression action (transient states are NOT suppressed).
function suppressionReason(event) {
  switch (event) {
    case 'bounce':
    case 'dropped':
      return 'hard_bounce';
    case 'spamreport':
      return 'complaint';
    case 'unsubscribe':
    case 'group_unsubscribe':
      return 'unsubscribe';
    default:
      return null; // delivered / open / click / deferred / blocked / processed
  }
}

async function leadIdForEmail(email) {
  if (!email) return null;
  const { rows } = await pool.query(`SELECT id FROM leads WHERE lower(email) = lower($1) LIMIT 1`, [email]);
  return rows.length ? rows[0].id : null;
}

router.post('/sendgrid', async (req, res) => {
  const raw = req.body; // Buffer (raw parser)
  const sig = verifySignature(req, raw);
  if (process.env.SENDGRID_WEBHOOK_PUBLIC_KEY && !sig.verified) {
    logger.error('sendgrid webhook signature rejected', { reason: sig.reason });
    return res.status(403).json({ ok: false, error: 'bad_signature' });
  }
  if (!sig.verified) logger.warn('sendgrid webhook UNVERIFIED (no key set)', {});

  let events;
  try {
    events = JSON.parse(Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw || '[]'));
  } catch (e) {
    logger.error('sendgrid webhook: bad JSON', { msg: e.message });
    return res.status(400).json({ ok: false, error: 'bad_json' });
  }
  if (!Array.isArray(events)) events = [events];

  // Respond fast; process best-effort (a webhook must not hang SendGrid).
  res.status(200).json({ ok: true, received: events.length });

  for (const ev of events) {
    try {
      const reason = suppressionReason(ev && ev.event);
      if (!reason) continue;
      const leadId = await leadIdForEmail(ev.email);
      if (!leadId) continue;
      await suppression.suppress(pool, leadId, reason);
      await pool
        .query(`INSERT INTO email_events (lead_id, event_type, url) VALUES ($1, $2, $3)`, [
          leadId,
          ev.event,
          String((ev.reason || ev.type || '') + '').slice(0, 500),
        ])
        .catch(() => {});
      logger.info('suppression from webhook', { leadId, event: ev.event, reason });
    } catch (e) {
      logger.error('webhook event handling failed', { msg: e.message });
    }
  }
});

module.exports = router;
