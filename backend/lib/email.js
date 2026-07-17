// ============================================================================
//  Reusable email sender — SendGrid Web API (@sendgrid/mail).
//  - Reads SENDGRID_API_KEY (already set on Railway).
//  - The From address MUST be on your authenticated domain (moveitclearit.com).
//  - Same sendEmail({to,subject,html,text,replyTo}) signature as before, so
//    campaign.js, the routes, and the cron keep working with no changes.
// ============================================================================

const sgMail = require('@sendgrid/mail');
const logger = require('./logger');
const config = require('./config');

if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
} else {
  logger.error('SENDGRID_API_KEY is not set — email sending will fail');
}

// "Name <email@domain>" -> { email, name };  "email@domain" -> { email }
function parseSender(raw) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(raw || '');
  if (m) {
    const name = m[1].replace(/^["']|["']$/g, '').trim();
    return name ? { email: m[2].trim(), name } : { email: m[2].trim() };
  }
  return { email: (raw || '').trim() };
}

// Small HTML -> text fallback so every email has a text/plain part.
function htmlToText(html = '') {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Send one email via SendGrid.
 * @param {{to:string, subject:string, html:string, text?:string, replyTo?:string,
 *          listUnsubscribeUrl?:string, categories?:string[], headers?:object}} opts
 * @returns {Promise<{messageId?:string, statusCode?:number}>}
 */
async function sendEmail({ to, subject, html, text, replyTo, listUnsubscribeUrl, categories, headers }) {
  if (!to) throw new Error('sendEmail: missing "to"');
  if (!subject) throw new Error('sendEmail: missing "subject"');

  // From MUST be on the authenticated domain. Default routes through central
  // config (brand name — NEVER the retired "We Move It. We Clear It." slogan).
  const from = parseSender(process.env.MAIL_FROM || config.FROM);
  const reply = replyTo || config.REPLY_TO;

  // RFC 8058 one-click unsubscribe: List-Unsubscribe + List-Unsubscribe-Post let
  // Gmail/Apple show a native Unsubscribe button and POST to our endpoint.
  const extraHeaders = { ...(headers || {}) };
  if (listUnsubscribeUrl) {
    extraHeaders['List-Unsubscribe'] = `<${listUnsubscribeUrl}>`;
    extraHeaders['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }

  const msg = {
    to,
    from,                       // must be on your authenticated domain
    subject,
    html,
    text: text || htmlToText(html),
    ...(reply ? { replyTo: reply } : {}),
    ...(Object.keys(extraHeaders).length ? { headers: extraHeaders } : {}),
    ...(Array.isArray(categories) && categories.length ? { categories } : {}),
    // This app runs its OWN open/click tracking (pixel + /api/track/click),
    // so turn SendGrid's off to avoid double-wrapping links.
    trackingSettings: {
      clickTracking: { enable: false, enableText: false },
      openTracking: { enable: false },
    },
  };

  try {
    const [resp] = await sgMail.send(msg);
    const messageId = resp && resp.headers && resp.headers['x-message-id'];
    logger.info('sendgrid accepted', {
      to,
      subject,
      statusCode: resp && resp.statusCode,   // 202 = accepted
      messageId,
    });
    return { messageId, statusCode: resp && resp.statusCode };
  } catch (err) {
    // SendGrid returns actionable detail in err.response.body (bad from, 403, etc.)
    const detail = (err && err.response && err.response.body) || err.message;
    logger.error('sendgrid send failed', { to, subject, detail });
    throw err;
  }
}

// Kept for compatibility with scripts/test-email.js.
async function verifyTransport() {
  if (!process.env.SENDGRID_API_KEY) {
    logger.error('SENDGRID_API_KEY missing');
    return false;
  }
  logger.info('SendGrid API key present');
  return true;
}

module.exports = { sendEmail, verifyTransport };
