// ============================================================================
//  BRAND CONFIG — edit these (or set the matching env vars) and every email
//  updates at once. Colors are chosen for high contrast + easy reading; swap
//  in your real palette and logo URL when ready.
// ============================================================================

const config = require('./config');

module.exports = {
  // --- Company details (single source of truth = lib/config.js) --------------
  //  Brand name is the VERIFIED public name — never the retired
  //  "We Move It. We Clear It." slogan. Postal address is env-only (may be
  //  empty until the owner supplies a real CAN-SPAM address).
  COMPANY_NAME:      config.BRAND_NAME,
  COMPANY_PHONE:     config.PHONE_DISPLAY,     // shown to readers
  COMPANY_PHONE_RAW: config.PHONE_RAW,         // used in tel: links
  COMPANY_ADDRESS:   config.POSTAL_ADDRESS,    // '' when unset — footer omits it

  // --- Logo ------------------------------------------------------------------
  // Must be a full public https URL to a PNG (email clients can't load local
  // files or, reliably, SVG). Your chevron mark ships as frontend/logo-email.png,
  // so once the Vercel frontend is deployed this becomes:
  //   https://<your-vercel-domain>/logo-email.png
  LOGO_URL:          process.env.LOGO_URL          || 'https://YOUR-VERCEL-DOMAIN.vercel.app/logo-email.png',

  // --- Official brand palette ------------------------------------------------
  //   Navy = foundation | Orange = action | Bone = clarity | Gold = accent only.
  //   No gradients, no neon, no off-palette colors, no yellow.
  BRAND_PRIMARY:   process.env.BRAND_PRIMARY   || '#0D1A2D', // Ink Navy — foundation, headers, headings, body text
  BRAND_ACTION:    process.env.BRAND_ACTION    || '#FF6A00', // Ember Orange — CTA buttons only (action)
  BRAND_SECONDARY: process.env.BRAND_SECONDARY || '#0D1A2D', // Ink Navy — secondary buttons
  BRAND_ACCENT:    process.env.BRAND_ACCENT    || '#D4A24C', // Antique Gold — subtle accent ONLY, never dominant
  BRAND_BG:        process.env.BRAND_BG        || '#F7F7F2', // Bone White — outer background / clean sections
  BRAND_CARD:      process.env.BRAND_CARD      || '#FFFFFF', // card background (max clarity)
  BRAND_TEXT:      process.env.BRAND_TEXT      || '#0D1A2D', // Ink Navy — body copy (high contrast on bone/white)
  BRAND_MUTED:     process.env.BRAND_MUTED     || 'rgba(13,26,45,0.60)', // lightened navy — footer / fine print
};
