// ============================================================================
//  POST /api/leads  — capture a lead from the popup.
//  Validates the email, stores lead + attribution, marks the discount active,
//  and fires the welcome email (non-blocking). De-dupes by email.
// ============================================================================

const express = require('express');
const router = express.Router();

const { pool } = require('../db');
const logger = require('../lib/logger');
const { normalizeEmail, isValidEmail, trunc } = require('../lib/validate');
const { sendWelcome } = require('../lib/campaign');

router.post('/', async (req, res) => {
  try {
    const b = req.body || {};
    const email = normalizeEmail(b.email);

    if (!isValidEmail(email)) {
      return res.status(400).json({ ok: false, error: 'invalid_email' });
    }

    const lead = {
      email,
      utm_source:   trunc(b.utm_source, 255),
      utm_medium:   trunc(b.utm_medium, 255),
      utm_campaign: trunc(b.utm_campaign, 255),
      utm_content:  trunc(b.utm_content, 255),
      referrer:     trunc(b.referrer, 1024),
      landing_page: trunc(b.landing_page, 1024),
      device:       trunc(b.device, 32),
    };

    // Insert, or refresh attribution if this email already exists.
    // We refresh UTM/referrer/etc. but never reset the drip stage, so repeat
    // submitters don't restart the email sequence.
    const q = `
      INSERT INTO leads
        (email, utm_source, utm_medium, utm_campaign, utm_content,
         referrer, landing_page, device, discount_claimed)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8, TRUE)
      ON CONFLICT ((lower(email))) DO UPDATE SET
        utm_source   = COALESCE(EXCLUDED.utm_source,   leads.utm_source),
        utm_medium   = COALESCE(EXCLUDED.utm_medium,   leads.utm_medium),
        utm_campaign = COALESCE(EXCLUDED.utm_campaign, leads.utm_campaign),
        utm_content  = COALESCE(EXCLUDED.utm_content,  leads.utm_content),
        referrer     = COALESCE(EXCLUDED.referrer,     leads.referrer),
        landing_page = COALESCE(EXCLUDED.landing_page, leads.landing_page),
        device       = COALESCE(EXCLUDED.device,       leads.device),
        discount_claimed = TRUE
      RETURNING id, (xmax = 0) AS inserted, followup_stage
    `;
    const params = [
      lead.email, lead.utm_source, lead.utm_medium, lead.utm_campaign,
      lead.utm_content, lead.referrer, lead.landing_page, lead.device,
    ];
    const { rows } = await pool.query(q, params);
    const { id, inserted, followup_stage } = rows[0];

    logger.info('lead captured', {
      id,
      email,
      inserted,                       // true = brand new, false = returning email
      device: lead.device,
      utm_source: lead.utm_source,
      referrer: lead.referrer,
      landing_page: lead.landing_page,
      discount_claimed: true,
    });

    // Send the welcome email only to brand-new leads (stage 0 -> 1).
    // Never block or fail the API on an email error.
    if (inserted || (followup_stage || 0) === 0) {
      sendWelcome({ id, email }).catch((e) =>
        logger.error('welcome email failed', { id, msg: e.message })
      );
    }

    return res.status(inserted ? 201 : 200).json({
      ok: true,
      id,
      discount_code: process.env.DISCOUNT_CODE || 'MOVE10',
      discount_percent: Number(process.env.DISCOUNT_PERCENT || 10),
    });
  } catch (e) {
    logger.error('lead insert failed', {
      msg: e.message,
      code: e.code,
      detail: e.detail,
      hint: e.hint,
      stack: e.stack,
    });
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

module.exports = router;
