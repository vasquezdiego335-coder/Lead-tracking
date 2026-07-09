/* ============================================================================
 *  GA4 loader + event tracking.
 *
 *  Fires these GA4 events:
 *    popup_open, email_submit, popup_close   (from popup.js)
 *    book_move_click, call_text_click, reviews_click, pricing_page_view
 *
 *  How to tag your existing buttons/links — add a data-attribute:
 *    <a href="/book"  data-ga-event="book_move_click">Book Your Move</a>
 *    <a href="tel:..." data-ga-event="call_text_click">Call / Text</a>
 *    <a href="#reviews" data-ga-event="reviews_click">Read Reviews</a>
 *
 *  For pricing page views, add data-page="pricing" to that page's <body>:
 *    <body data-page="pricing"> ... </body>
 * ========================================================================== */
(function () {
  var cfg = window.LEAD_CONFIG || {};
  var GA_ID = cfg.GA4_ID || 'G-XXXXXXX';

  // --- Load the GA4 (gtag.js) library ---------------------------------------
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
  document.head.appendChild(s);

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);

  // --- Public helper: window.track('event_name', { ...params }) --------------
  window.track = function (eventName, params) {
    try { window.gtag('event', eventName, params || {}); } catch (e) {}
    if (cfg.DEBUG) console.log('[GA4]', eventName, params || {});
  };

  // --- Delegated click tracking for any element with data-ga-event -----------
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-ga-event]');
    if (!el) return;
    window.track(el.getAttribute('data-ga-event'), {
      label: el.getAttribute('data-ga-label') || (el.textContent || '').trim().slice(0, 80),
      href: el.getAttribute('href') || undefined,
    });
  });

  // --- Automatic pricing page view ------------------------------------------
  document.addEventListener('DOMContentLoaded', function () {
    if (document.body && document.body.getAttribute('data-page') === 'pricing') {
      window.track('pricing_page_view', { page_location: window.location.href });
    }
  });
})();
