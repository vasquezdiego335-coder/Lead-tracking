// ============================================================================
//  Email template renderer.
//  Loads templates/emailN.html, injects brand tokens + per-lead tracking, and
//  returns ready-to-send HTML. Open + click tracking are wired in here so the
//  templates stay pure HTML.
// ============================================================================

const fs = require('fs');
const path = require('path');
const brand = require('./brand');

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
  return (process.env.PUBLIC_BASE_URL || 'https://your-backend.up.railway.app').replace(/\/+$/, '');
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
  const bookDest = process.env.BOOK_URL || 'https://your-site.com/book';
  const siteDest = process.env.SITE_URL || 'https://moveitclearit.com';

  const tokens = {
    ...brand,
    DISCOUNT_CODE:    process.env.DISCOUNT_CODE    || 'MOVE10',
    DISCOUNT_PERCENT: process.env.DISCOUNT_PERCENT || '10',
    // CTA that records a click then redirects to your booking page
    BOOK_URL:         trackedUrl(lead.id, stage, bookDest),
    // Tracked website link — records the click (by lead + email stage) then 302s to the site
    SITE_URL:         trackedUrl(lead.id, stage, siteDest),
    CALL_URL:         'tel:' + (brand.COMPANY_PHONE_RAW || ''),
    // 1x1 open-tracking pixel
    TRACKING_PIXEL:   `<img src="${base}/api/track/open?lid=${lead.id}&e=${stage}" width="1" height="1" alt="" style="display:block;border:0;height:1px;width:1px;" />`,
    UNSUBSCRIBE_URL:  `${base}/api/track/unsubscribe?lid=${lead.id}`,
    YEAR:             String(new Date().getFullYear()),
  };

  let html = loadTemplate(stage);
  for (const [key, val] of Object.entries(tokens)) {
    html = html.split(`{{${key}}}`).join(val == null ? '' : String(val));
  }
  return html;
}

module.exports = { renderEmail };
