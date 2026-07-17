// ============================================================================
//  Campaign logic — the single place that "sends email N to a lead".
//  Used by BOTH the API (welcome email on signup) and the weekly cron.
//  Every send: renders template -> sends -> logs an email_event -> advances the
//  lead's followup_stage. A send failure is logged but never throws upward.
// ============================================================================

const { pool } = require('../db');
const { sendEmail } = require('./email');
const { renderEmail, unsubscribeUrl } = require('./templates');
const suppression = require('./suppression');
const config = require('./config');
const logger = require('./logger');

// Subjects for the 4-stage lead drip. Stage roles (see templates/emailN.html):
//   1 = Welcome + discount   2 = Brand story   3 = Urgency   4 = Re-engagement
const SUBJECTS = {
  1: 'Welcome to Move It Clear It — your discount is inside',
  2: 'Pay for muscle, not markup',
  3: 'Weekends fill up fast — lock in your date',
  4: 'Still planning your move?',
};

const MAX_STAGE = 4;

/**
 * Send stage `stage` (1..4) to a lead, record it, advance the drip.
 * Every send: (1) suppression guard on the LATEST lead state, (2) claim the
 * (lead,stage) 'sent' row BEFORE sending so a double cron run / retry can't
 * double-send, (3) render + send, (4) advance the drip. A skipped/duplicate
 * send is not an error.
 * @param {{id:number, email:string}} lead
 * @param {number} stage
 * @returns {Promise<{ok:boolean, error?:string, skipped?:string, duplicate?:boolean}>}
 */
async function sendStage(lead, stage) {
  const subject = SUBJECTS[stage];
  if (!subject) return { ok: false, error: `unknown stage ${stage}` };

  // (0) The welcome (stage 1) IS the discount email — never render an expired /
  // disabled discount. If the offer isn't valid, cancel this send honestly.
  if (stage === 1 && !config.discountIsValid()) {
    logger.warn('discount stage skipped — offer not valid', { leadId: lead.id, stage });
    return { ok: false, skipped: 'discount_inactive' };
  }

  // (1) Suppression guard — load latest state immediately before sending.
  const guard = await suppression.check(pool, lead.id, { kind: 'promotional' });
  if (!guard.allowed) {
    logger.info('send suppressed', { leadId: lead.id, stage, reason: guard.reason });
    return { ok: false, skipped: guard.reason };
  }
  const to = (guard.lead && guard.lead.email) || lead.email; // freshest email

  // (2) Idempotency claim — the partial unique index (lead_id, email_number)
  // WHERE event_type='sent' makes this atomic across concurrent workers.
  let claimed;
  try {
    claimed = await pool.query(
      `INSERT INTO email_events (lead_id, email_number, event_type)
       VALUES ($1, $2, 'sent')
       ON CONFLICT (lead_id, email_number) WHERE event_type = 'sent'
       DO NOTHING
       RETURNING id`,
      [lead.id, stage]
    );
  } catch (e) {
    // Pre-migration DB (no unique index): fall back to a soft existence check.
    const dup = await pool
      .query(
        `SELECT 1 FROM email_events WHERE lead_id=$1 AND email_number=$2 AND event_type='sent' LIMIT 1`,
        [lead.id, stage]
      )
      .catch(() => ({ rowCount: 0 }));
    if (dup.rowCount) return { ok: true, duplicate: true };
    await pool
      .query(`INSERT INTO email_events (lead_id, email_number, event_type) VALUES ($1,$2,'sent')`, [lead.id, stage])
      .catch(() => {});
    claimed = { rowCount: 1 };
  }
  if (!claimed.rowCount) {
    logger.info('send skipped — already sent (idempotent)', { leadId: lead.id, stage });
    return { ok: true, duplicate: true };
  }

  // (3) Render + send.
  try {
    const html = renderEmail(stage, { id: lead.id, email: to });
    const info = await sendEmail({
      to,
      subject,
      html,
      listUnsubscribeUrl: unsubscribeUrl(lead.id),
      categories: ['lead-drip', `stage-${stage}`],
    });

    await pool.query(
      `UPDATE leads SET followup_stage = GREATEST(followup_stage, $2), last_emailed_at = NOW() WHERE id = $1`,
      [lead.id, stage]
    );

    logger.info('email sent', { leadId: lead.id, stage, messageId: info.messageId });
    return { ok: true };
  } catch (e) {
    // Release the claim so a later retry can re-send, and log the failure.
    await pool
      .query(`DELETE FROM email_events WHERE lead_id=$1 AND email_number=$2 AND event_type='sent'`, [lead.id, stage])
      .catch(() => {});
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
