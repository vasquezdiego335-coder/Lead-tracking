// ============================================================================
//  BRAND CONFIG — edit these (or set the matching env vars) and every email
//  updates at once. Colors are chosen for high contrast + easy reading; swap
//  in your real palette and logo URL when ready.
// ============================================================================

module.exports = {
  // --- Company details -------------------------------------------------------
  COMPANY_NAME:      process.env.COMPANY_NAME      || 'We Move It. We Clear It.',
  COMPANY_PHONE:     process.env.COMPANY_PHONE     || '(555) 123-4567',   // shown to readers
  COMPANY_PHONE_RAW: process.env.COMPANY_PHONE_RAW || '+15551234567',     // used in tel: links
  COMPANY_ADDRESS:   process.env.COMPANY_ADDRESS   || 'Your City, ST',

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
