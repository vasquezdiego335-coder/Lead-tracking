// ============================================================================
//  Email template renderer.
//  Loads templates/emailN.html, injects brand tokens + per-lead tracking, and
//  returns ready-to-send HTML. Open + click tracking are wired in here so the
//  templates stay pure HTML.
// ============================================================================

const fs = require('fs');
const path = require('path');
const brand = require('./brand');
const config = require('./config');
const { sign } = require('./unsub-token');

const TEMPLATE_DIR = path.join(__dirname, '..', 'templates');
const cache = {};

function loadTemplate(stage) {
  if (!cache[stage]) {
    cache[stage] = fs.readFileSync(path.join(TEMPLATE_DIR, `email${stage}.html`), 'utf8');
  }
  return cache[stage];
}

function baseUrl() {
  // Public URL of THIS backend (for open pixel + click redirects + unsubscribe).
  return config.PUBLIC_BASE_URL || (process.env.PUBLIC_BASE_URL || 'https://your-backend.up.railway.app').replace(/\/+$/, '');
}

// Signed one-click unsubscribe URL for a lead (HMAC token, not a guessable id).
function unsubscribeUrl(leadId) {
  return `${baseUrl()}/api/track/unsubscribe?t=${encodeURIComponent(sign(leadId))}`;
}

// Wrap a destination URL in the click tracker so we record the click, then 302.
function trackedUrl(leadId, stage, dest) {
  const u = new URL('/api/track/click', baseUrl());
  u.searchParams.set('lid', String(leadId));
  u.searchParams.set('e', String(stage));
  u.searchParams.set('u', dest);
  return u.toString();
}

/**
 * Render the HTML for one email.
 * @param {number} stage 1..4
 * @param {{id:number, email:string}} lead
 */
function renderEmail(stage, lead) {
  const base = baseUrl();
  const bookDest = config.BOOK_URL;
  const siteDest = config.SITE_URL;

  // Only render a VALID discount; an expired/disabled offer resolves to empty
  // so a phantom "MOVE10" can never ship (campaign.js also skips the stage-1
  // discount email when the offer isn't valid).
  const discount = config.discountForRender();

  const tokens = {
    ...brand,
    COMPANY_ADDRESS:  config.POSTAL_ADDRESS,   // '' when unset — footer omits it
    DISCOUNT_CODE:    discount ? discount.code : '',
    DISCOUNT_PERCENT: discount ? String(discount.percent) : '',
    // CTA that records a click then redirects to your booking page
    BOOK_URL:         trackedUrl(lead.id, stage, bookDest),
    // Tracked website link — records the click (by lead + email stage) then 302s to the site
    SITE_URL:         trackedUrl(lead.id, stage, siteDest),
    CALL_URL:         'tel:' + (config.PHONE_RAW || ''),
    SUPPORT_EMAIL:    config.SUPPORT_EMAIL,
    // 1x1 open-tracking pixel
    TRACKING_PIXEL:   `<img src="${base}/api/track/open?lid=${lead.id}&e=${stage}" width="1" height="1" alt="" style="display:block;border:0;height:1px;width:1px;" />`,
    UNSUBSCRIBE_URL:  unsubscribeUrl(lead.id),
    YEAR:             String(new Date().getFullYear()),
  };

  let html = loadTemplate(stage);
  for (const [key, val] of Object.entries(tokens)) {
    html = html.split(`{{${key}}}`).join(val == null ? '' : String(val));
  }
  return html;
}

module.exports = { renderEmail, unsubscribeUrl };
