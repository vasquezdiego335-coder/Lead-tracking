// ============================================================================
//  CENTRAL EMAIL CONFIG  — the single typed source of truth for identity,
//  links, discount, and deliverability values used by every send path.
//  ---------------------------------------------------------------------------
//  Values resolve from env first, then a safe default. VERIFIED real values
//  (phone, support email, brand name, site) are baked as defaults; UNVERIFIED
//  values (legal name, postal address, privacy/terms URLs) default to EMPTY so
//  a template omits them rather than shipping a guess. `configWarnings()` lists
//  what is still unset so the health check / docs can flag CAN-SPAM gaps.
//
//  Do NOT scatter these constants through templates — import from here.
// ============================================================================

'use strict';

const trimSlash = (u) => String(u || '').replace(/\/+$/, '');
const bool = (v, dflt) => (v == null || v === '' ? dflt : /^(1|true|yes|on)$/i.test(String(v)));

// ── Identity ────────────────────────────────────────────────────────────────
// Public brand name is VERIFIED ("Move It Clear It" — the retired "We Move It.
// We Clear It." slogan must never appear). Legal business name is UNVERIFIED,
// so it defaults to the public name until the owner confirms it.
const BRAND_NAME = process.env.BRAND_NAME || 'Move It Clear It';
const LEGAL_NAME = process.env.LEGAL_NAME || BRAND_NAME;

// Phone + support email are VERIFIED from the live transactional templates.
const PHONE_DISPLAY = process.env.COMPANY_PHONE || '862-640-0625';
const PHONE_RAW = process.env.COMPANY_PHONE_RAW || '+18626400625';
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'hello@moveitclearit.com';
const REPLY_TO = process.env.MAIL_REPLY_TO || SUPPORT_EMAIL;
const FROM_NAME = process.env.FROM_NAME || BRAND_NAME;
const FROM_EMAIL = process.env.FROM_EMAIL || SUPPORT_EMAIL;

// ── Links ─────────────────────────────────────────────────────────────────
const SITE_URL = trimSlash(process.env.SITE_URL || 'https://moveitclearit.com');
const BOOK_URL = trimSlash(process.env.BOOK_URL || SITE_URL);
// Public URL of THIS backend — needed for tracking pixel + click + unsubscribe.
const PUBLIC_BASE_URL = trimSlash(process.env.PUBLIC_BASE_URL || '');
// UNVERIFIED legal/marketing URLs — empty means "omit", never a placeholder '#'.
const PRIVACY_URL = trimSlash(process.env.PRIVACY_URL || '');
const TERMS_URL = trimSlash(process.env.TERMS_URL || '');
const PREFERENCES_URL = trimSlash(process.env.PREFERENCES_URL || '');

// CAN-SPAM requires a real physical postal address on promotional mail.
// UNVERIFIED — must be supplied via env before promotional sending is compliant.
const POSTAL_ADDRESS = String(process.env.COMPANY_POSTAL_ADDRESS || '').trim();

const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || 'America/New_York';

// ── Discount ────────────────────────────────────────────────────────────────
/**
 * @typedef {Object} DiscountConfig
 * @property {string}  id
 * @property {boolean} active
 * @property {string}  code
 * @property {'percentage'|'fixed'} type
 * @property {number}  value
 * @property {Date|null} startsAt
 * @property {Date|null} expiresAt
 * @property {string}  termsUrl
 */
const parseDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** @type {DiscountConfig} */
const DISCOUNT = {
  id: process.env.DISCOUNT_ID || 'welcome-10',
  active: bool(process.env.DISCOUNT_ACTIVE, true),
  code: process.env.DISCOUNT_CODE || 'MOVE10',
  type: process.env.DISCOUNT_TYPE === 'fixed' ? 'fixed' : 'percentage',
  value: Number(process.env.DISCOUNT_PERCENT || process.env.DISCOUNT_VALUE || 10),
  startsAt: parseDate(process.env.DISCOUNT_STARTS_AT),
  expiresAt: parseDate(process.env.DISCOUNT_EXPIRES_AT),
  termsUrl: trimSlash(process.env.DISCOUNT_TERMS_URL || ''),
};

/**
 * Is the discount valid to advertise RIGHT NOW? Checks active flag + window.
 * A template must fall back to non-discount copy when this returns false, so an
 * expired/disabled code can never render.
 * @param {Date} [now]
 * @returns {boolean}
 */
function discountIsValid(now = new Date()) {
  if (!DISCOUNT.active) return false;
  if (!DISCOUNT.code) return false;
  if (!(Number(DISCOUNT.value) > 0)) return false;
  if (DISCOUNT.startsAt && now < DISCOUNT.startsAt) return false;
  if (DISCOUNT.expiresAt && now > DISCOUNT.expiresAt) return false;
  return true;
}

/**
 * The code/percent to render, or null when no valid discount exists.
 * @param {Date} [now]
 * @returns {{code:string, percent:number}|null}
 */
function discountForRender(now = new Date()) {
  return discountIsValid(now) ? { code: DISCOUNT.code, percent: DISCOUNT.value } : null;
}

// ── Secrets presence (never expose values) ──────────────────────────────────
const HAS_SENDGRID_KEY = !!process.env.SENDGRID_API_KEY;
const HAS_UNSUB_SECRET = !!process.env.UNSUB_SECRET;
const HAS_WEBHOOK_KEY = !!process.env.SENDGRID_WEBHOOK_PUBLIC_KEY;

/**
 * List of unset critical values that block full production readiness /
 * CAN-SPAM compliance. Surfaced by /health and the deliverability docs.
 * @returns {string[]}
 */
function configWarnings() {
  const w = [];
  if (!PUBLIC_BASE_URL) w.push('PUBLIC_BASE_URL unset — tracking/unsubscribe links are dead');
  if (!POSTAL_ADDRESS) w.push('COMPANY_POSTAL_ADDRESS unset — promotional mail is not CAN-SPAM compliant');
  if (!HAS_UNSUB_SECRET) w.push('UNSUB_SECRET unset — unsubscribe tokens use a derived fallback secret');
  if (!HAS_WEBHOOK_KEY) w.push('SENDGRID_WEBHOOK_PUBLIC_KEY unset — bounce/complaint webhook signature is UNVERIFIED');
  if (!HAS_SENDGRID_KEY) w.push('SENDGRID_API_KEY unset — email sending will fail');
  if (!process.env.LEGAL_NAME) w.push('LEGAL_NAME unset — using public brand name (confirm legal entity)');
  return w;
}

module.exports = {
  BRAND_NAME,
  LEGAL_NAME,
  PHONE_DISPLAY,
  PHONE_RAW,
  SUPPORT_EMAIL,
  REPLY_TO,
  FROM_NAME,
  FROM_EMAIL,
  FROM: `${FROM_NAME} <${FROM_EMAIL}>`,
  SITE_URL,
  BOOK_URL,
  PUBLIC_BASE_URL,
  PRIVACY_URL,
  TERMS_URL,
  PREFERENCES_URL,
  POSTAL_ADDRESS,
  DEFAULT_TIMEZONE,
  DISCOUNT,
  discountIsValid,
  discountForRender,
  HAS_SENDGRID_KEY,
  HAS_UNSUB_SECRET,
  HAS_WEBHOOK_KEY,
  configWarnings,
};
