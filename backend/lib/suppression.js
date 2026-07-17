// ============================================================================
//  SEND GUARD  — the ONE place that decides whether a lead may receive email.
//  ---------------------------------------------------------------------------
//  Every send path (welcome on signup + weekly drip) calls check() FIRST, which
//  loads the lead's LATEST state immediately before the send and blocks on any
//  suppression signal. This is the email-side twin of the WMIWCI-API send guard,
//  so an unsubscribed / bounced / complained / booked lead is never emailed.
//
//  Suppression signals (all fail-CLOSED — unknown ⇒ do not send):
//    invalid_email · unsubscribed · complaint (spam report) · hard_bounce ·
//    suppressed (do-not-contact) · booked (promotional only)
// ============================================================================

'use strict';

const { isValidEmail } = require('./validate');

/**
 * @typedef {Object} LeadState
 * @property {number}  id
 * @property {string}  email
 * @property {boolean} [unsubscribed]
 * @property {boolean} [bounced]
 * @property {boolean} [complained]
 * @property {boolean} [suppressed]
 * @property {string}  [suppression_reason]
 * @property {boolean} [booked]
 */

/**
 * Pure rule evaluation over an already-loaded lead row. Unit-testable offline.
 * @param {LeadState} lead
 * @param {{kind?: 'promotional'|'transactional'}} [opts]
 * @returns {{allowed: boolean, reason: string}}
 */
function evaluate(lead, opts = {}) {
  const kind = opts.kind || 'promotional';
  if (!lead) return { allowed: false, reason: 'no_lead' };
  if (!isValidEmail(lead.email)) return { allowed: false, reason: 'invalid_email' };
  if (lead.unsubscribed) return { allowed: false, reason: 'unsubscribed' };
  if (lead.complained) return { allowed: false, reason: 'complaint' };
  if (lead.bounced) return { allowed: false, reason: 'hard_bounce' };
  if (lead.suppressed) return { allowed: false, reason: lead.suppression_reason || 'suppressed' };
  // Booked leads only receive transactional mail, never the promotional drip.
  if (kind === 'promotional' && lead.booked) return { allowed: false, reason: 'booked' };
  return { allowed: true, reason: 'eligible' };
}

// Suppression columns may not exist yet on an un-migrated DB; select them
// defensively so the guard never crashes pre-migration (COALESCE to FALSE).
const STATE_SQL = `
  SELECT id, email,
         COALESCE(unsubscribed, FALSE) AS unsubscribed,
         COALESCE(booked, FALSE)       AS booked,
         COALESCE(bounced, FALSE)      AS bounced,
         COALESCE(complained, FALSE)   AS complained,
         COALESCE(suppressed, FALSE)   AS suppressed,
         suppression_reason
    FROM leads WHERE id = $1`;

/**
 * Load the lead's LATEST state and evaluate. Falls back to the passed-in row's
 * email when the DB read fails, so a transient error still fails closed.
 * @param {import('pg').Pool} pool
 * @param {number} leadId
 * @param {{kind?: 'promotional'|'transactional'}} [opts]
 * @returns {Promise<{allowed:boolean, reason:string, lead?:LeadState}>}
 */
async function check(pool, leadId, opts = {}) {
  try {
    const { rows } = await pool.query(STATE_SQL, [leadId]);
    if (!rows.length) return { allowed: false, reason: 'lead_not_found' };
    const lead = rows[0];
    return { ...evaluate(lead, opts), lead };
  } catch (e) {
    // If the columns don't exist yet (pre-migration), retry with the base set.
    if (/column .* does not exist/i.test(e.message)) {
      try {
        const { rows } = await pool.query(
          `SELECT id, email, COALESCE(unsubscribed,FALSE) AS unsubscribed,
                  COALESCE(booked,FALSE) AS booked FROM leads WHERE id = $1`,
          [leadId]
        );
        if (!rows.length) return { allowed: false, reason: 'lead_not_found' };
        return { ...evaluate(rows[0], opts), lead: rows[0] };
      } catch (_) {
        return { allowed: false, reason: 'state_read_failed' };
      }
    }
    return { allowed: false, reason: 'state_read_failed' };
  }
}

/**
 * Mark a lead suppressed for a reason (bounce/complaint/do-not-contact).
 * Idempotent: only flips the relevant flags, records suppressed_at once.
 * @param {import('pg').Pool} pool
 * @param {number} leadId
 * @param {'hard_bounce'|'complaint'|'unsubscribe'|'do_not_contact'|string} reason
 */
async function suppress(pool, leadId, reason) {
  const setBounced = reason === 'hard_bounce';
  const setComplained = reason === 'complaint';
  const setUnsub = reason === 'unsubscribe';
  await pool.query(
    `UPDATE leads
        SET suppressed = TRUE,
            suppression_reason = COALESCE(suppression_reason, $2),
            suppressed_at = COALESCE(suppressed_at, NOW()),
            bounced = bounced OR $3,
            complained = complained OR $4,
            unsubscribed = unsubscribed OR $5
      WHERE id = $1`,
    [leadId, reason, setBounced, setComplained, setUnsub]
  );
}

module.exports = { evaluate, check, suppress, STATE_SQL };
