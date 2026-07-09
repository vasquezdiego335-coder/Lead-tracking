/* ============================================================================
 *  FRONTEND CONFIG — edit these values, then include this file first.
 * ========================================================================== */
window.LEAD_CONFIG = {
  // Your Railway backend endpoint (the /api/leads route).
  API_URL: 'https://YOUR-BACKEND.up.railway.app/api/leads',

  // Your GA4 Measurement ID. Replace the placeholder.
  GA4_ID: 'G-XXXXXXX',

  DISCOUNT_PERCENT: 10,

  // Popup timing / behavior
  SHOW_DELAY_MS: 0,                 // 0 = show immediately on page load
  REOPEN_AFTER_CLOSE_HOURS: 24,     // if they click X, wait this long before showing again
                                    // (people who SUBMIT are never shown it again)

  // Brand colors for the popup (official palette — match your emails)
  BRAND: {
    primary: '#0D1A2D',   // Ink Navy — foundation / headings
    action:  '#FF6A00',   // Ember Orange — CTA button
    accent:  '#D4A24C',   // Antique Gold — subtle accent only
    success: '#0D1A2D',   // Ink Navy — success text
  },

  DEBUG: false,                     // true = log GA4 events to the console
};
