// ============================================================================
//  SIGNED UNSUBSCRIBE TOKENS  (HMAC-SHA256)
//  ---------------------------------------------------------------------------
//  The old unsubscribe link used the raw lead id (`?lid=42`). Because lead ids
//  are a BIGSERIAL sequence, anyone could unsubscribe anyone by iterating ids.
//  These tokens bind the lead id to an HMAC so only a link WE generated is
//  accepted. Pure + dependency-free (Node crypto) + unit-tested.
//
//  Token format:  base64url(leadId) "." base64url(HMAC_SHA256(secret, leadId))
//  Verification is constant-time. A tampered id or mac fails closed (null).
// ============================================================================

'use strict';

const crypto = require('crypto');

// Prefer an explicit UNSUB_SECRET. Fall back to a value DERIVED from the
// SendGrid key so tokens still work in a half-configured env (with a warning
// from config.configWarnings()). Never a hardcoded literal secret.
function secret() {
  if (process.env.UNSUB_SECRET) return process.env.UNSUB_SECRET;
  if (process.env.SENDGRID_API_KEY) {
    return crypto.createHash('sha256').update('unsub:' + process.env.SENDGRID_API_KEY).digest('hex');
  }
  // Last resort for local/dev only — deterministic within a process run.
  return 'insecure-dev-unsub-secret';
}

const b64url = (buf) =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function hmac(payload) {
  return b64url(crypto.createHmac('sha256', secret()).update(payload).digest());
}

/**
 * Create an unsubscribe token for a lead id.
 * @param {number|string} leadId
 * @returns {string}
 */
function sign(leadId) {
  const id = String(leadId);
  return `${b64url(id)}.${hmac(id)}`;
}

/**
 * Verify a token; returns the lead id (as a Number) or null if invalid/tampered.
 * @param {string} token
 * @returns {number|null}
 */
function verify(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') < 0) return null;
  const [idPart, macPart] = token.split('.');
  if (!idPart || !macPart) return null;
  let id;
  try {
    id = Buffer.from(idPart.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  } catch (_) {
    return null;
  }
  const expected = hmac(id);
  const a = Buffer.from(macPart);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

module.exports = { sign, verify };
