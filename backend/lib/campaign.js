// ============================================================================
//  Campaign logic — the single place that "sends email N to a lead".
//  Used by BOTH the API (welcome email on signup) and the weekly cron.
//  Every send: renders template -> sends -> logs an email_event -> advances the
//  lead's followup_stage. A send failure is logged but never throws upward.
// ============================================================================

const { pool } = require('../db');
const { sendEmail } = require('./email');
const { renderEmail } = require('./templates');
const logger = require('./logger');

const SUBJECTS = {
  1: "Thanks for signing up — here's your 10% off",
  2: 'Are you ready to book your move?',
  3: 'Your 10% discount is still active',
  4: 'We can schedule your move today',
};

const MAX_STAGE = 4;

/**
 * Send stage `stage` (1..4) to a lead, record it, advance the drip.
 * @param {{id:number, email:string}} lead
 * @param {number} stage
 * @returns {Promise<{ok:boolean, error?:string}>}
 */
async function sendStage(lead, stage) {
  const subject = SUBJECTS[stage];
  if (!subject) return { ok: false, error: `unknown stage ${stage}` };

  try {
    const html = renderEmail(stage, lead);
    const info = await sendEmail({ to: lead.email, subject, html });

    await pool.query(
      `INSERT INTO email_events (lead_id, email_number, event_type) VALUES ($1, $2, 'sent')`,
      [lead.id, stage]
    );
    await pool.query(
      `UPDATE leads SET followup_stage = $2, last_emailed_at = NOW() WHERE id = $1`,
      [lead.id, stage]
    );

    logger.info('email sent', { leadId: lead.id, stage, messageId: info.messageId });
    return { ok: true };
  } catch (e) {
    // Record the failure but keep the caller alive.
    await pool
      .query(
        `INSERT INTO email_events (lead_id, email_number, event_type, url) VALUES ($1, $2, 'error', $3)`,
        [lead.id, stage, String(e.message).slice(0, 500)]
      )
      .catch(() => {});
    logger.error('email send failed', { leadId: lead.id, stage, msg: e.message });
    return { ok: false, error: e.message };
  }
}

// Welcome email = stage 1, sent immediately when a lead signs up.
function sendWelcome(lead) {
  return sendStage(lead, 1);
}

module.exports = { sendStage, sendWelcome, SUBJECTS, MAX_STAGE };
