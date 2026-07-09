/* ============================================================================
 *  "Get 10% Off Your Move" popup.
 *  - Injects itself into the page (no HTML to paste).
 *  - Appears immediately (configurable delay).
 *  - Captures UTM + referrer + landing page + device + timestamp.
 *  - POSTs the email + attribution to your Railway backend.
 *  - Fires GA4 events: popup_open, email_submit, popup_close.
 *  Requires: config.js and analytics.js loaded BEFORE this file.
 * ========================================================================== */
(function () {
  var cfg = window.LEAD_CONFIG || {};
  var KEY_SUBMITTED = 'moveit_lead_submitted';
  var KEY_CLOSED_AT = 'moveit_lead_closed_at';
  var KEY_UTM       = 'moveit_utm';

  var track = window.track || function () {};

  /* ---------- helpers ------------------------------------------------------ */

  function params() { return new URLSearchParams(window.location.search); }

  function detectDevice() {
    var ua = navigator.userAgent || '';
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
    if (/Mobi|iPhone|Android|iPod|Windows Phone/i.test(ua)) return 'mobile';
    return 'desktop';
  }

  // First-touch UTM: capture on first visit, keep for the session.
  function captureUTM() {
    var p = params();
    var data = {
      utm_source:   p.get('utm_source'),
      utm_medium:   p.get('utm_medium'),
      utm_campaign: p.get('utm_campaign'),
      utm_content:  p.get('utm_content'),
      referrer:     document.referrer || null,
      landing_page: window.location.href,
      device:       detectDevice(),
      timestamp:    new Date().toISOString(),
    };
    try {
      var saved = JSON.parse(sessionStorage.getItem(KEY_UTM) || 'null');
      if (saved) {
        ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'referrer', 'landing_page'].forEach(function (k) {
          if (!data[k] && saved[k]) data[k] = saved[k];   // keep the first-touch value
        });
      } else {
        sessionStorage.setItem(KEY_UTM, JSON.stringify(data));
      }
    } catch (e) { /* private mode — ignore */ }
    return data;
  }

  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((v || '').trim());
  }

  function shouldShow() {
    try {
      if (localStorage.getItem(KEY_SUBMITTED) === '1') return false;  // already gave us their email
      var closedAt = Number(localStorage.getItem(KEY_CLOSED_AT) || 0);
      var hrs = cfg.REOPEN_AFTER_CLOSE_HOURS != null ? cfg.REOPEN_AFTER_CLOSE_HOURS : 24;
      if (closedAt && (Date.now() - closedAt) < hrs * 3600 * 1000) return false;
    } catch (e) { /* ignore */ }
    return true;
  }

  function applyBrand() {
    var b = cfg.BRAND || {};
    var root = document.documentElement.style;
    if (b.primary) root.setProperty('--lead-primary', b.primary);
    if (b.action)  root.setProperty('--lead-action',  b.action);
    if (b.accent)  root.setProperty('--lead-accent',  b.accent);
    if (b.success) root.setProperty('--lead-success', b.success);
  }

  /* ---------- build + wire the popup --------------------------------------- */

  function build() {
    var pct = cfg.DISCOUNT_PERCENT || 10;

    var overlay = document.createElement('div');
    overlay.className = 'lead-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'lead-title');

    overlay.innerHTML =
      '<div class="lead-card">' +
        '<button type="button" class="lead-close" aria-label="Close">&times;</button>' +
        '<h2 id="lead-title" class="lead-title">Get ' + pct + '% Off Your Move</h2>' +
        '<p class="lead-sub">Enter your email and we\'ll send your discount right away. No obligation.</p>' +
        '<form class="lead-form" novalidate>' +
          '<input class="lead-input" type="email" name="email" inputmode="email" ' +
                 'autocomplete="email" placeholder="Your email address" aria-label="Your email address" required />' +
          '<button type="submit" class="lead-submit">Get My ' + pct + '% Off</button>' +
        '</form>' +
        '<p class="lead-msg lead-error-msg" role="alert"></p>' +
        '<p class="lead-msg lead-success-msg" role="status"></p>' +
        '<p class="lead-fine">We respect your privacy. We\'ll only use your email to send your discount and helpful moving info. Unsubscribe anytime.</p>' +
      '</div>';

    document.body.appendChild(overlay);

    var card    = overlay.querySelector('.lead-card');
    var form    = overlay.querySelector('.lead-form');
    var input   = overlay.querySelector('.lead-input');
    var submit  = overlay.querySelector('.lead-submit');
    var closeEl = overlay.querySelector('.lead-close');
    var errEl   = overlay.querySelector('.lead-error-msg');
    var okEl    = overlay.querySelector('.lead-success-msg');

    function open() {
      requestAnimationFrame(function () { overlay.classList.add('lead-visible'); });
      try { input.focus(); } catch (e) {}
      track('popup_open', { discount_percent: pct });
    }

    function close(reason) {
      overlay.classList.remove('lead-visible');
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 220);
      try { localStorage.setItem(KEY_CLOSED_AT, String(Date.now())); } catch (e) {}
      track('popup_close', { reason: reason || 'x_button' });
    }

    function showError(msg) {
      errEl.textContent = msg;
      errEl.classList.add('lead-show');
      okEl.classList.remove('lead-show');
      input.classList.add('lead-invalid');
    }

    // X button — closes with NO tracking of an email (only the GA4 close event).
    closeEl.addEventListener('click', function () { close('x_button'); });

    // Click outside the card closes too.
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close('backdrop'); });

    // ESC closes.
    document.addEventListener('keydown', function onKey(e) {
      if (e.key === 'Escape' && overlay.parentNode) { close('escape'); document.removeEventListener('keydown', onKey); }
    });

    input.addEventListener('input', function () { input.classList.remove('lead-invalid'); errEl.classList.remove('lead-show'); });

    // Submit.
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = (input.value || '').trim();

      if (!validEmail(email)) {
        showError('Please enter a valid email address.');
        input.focus();
        return;
      }

      submit.disabled = true;
      submit.textContent = 'Sending...';

      var payload = Object.assign({ email: email }, captureUTM());

      fetch(cfg.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (body) { return { res: res, body: body }; }); })
        .then(function (r) {
          if (!r.res.ok || !r.body.ok) {
            throw new Error((r.body && r.body.error) || 'request_failed');
          }
          // Success
          try { localStorage.setItem(KEY_SUBMITTED, '1'); } catch (e) {}
          track('email_submit', {
            discount_percent: pct,
            utm_source: payload.utm_source || undefined,
            utm_campaign: payload.utm_campaign || undefined,
            device: payload.device,
          });
          form.style.display = 'none';
          okEl.innerHTML = 'You\'re all set! &#127881;<br>Check your email for your ' + pct + '% off code.';
          okEl.classList.add('lead-show');
          errEl.classList.remove('lead-show');
          setTimeout(function () { close('submitted'); }, 4000);
        })
        .catch(function (err) {
          submit.disabled = false;
          submit.textContent = 'Get My ' + pct + '% Off';
          showError('Something went wrong. Please try again, or call us at ' + (cfg.PHONE || 'the number on our site') + '.');
          if (cfg.DEBUG) console.error('[lead] submit error', err);
        });
    });

    open();
  }

  /* ---------- boot --------------------------------------------------------- */

  function boot() {
    if (!shouldShow()) return;
    applyBrand();
    var delay = cfg.SHOW_DELAY_MS != null ? cfg.SHOW_DELAY_MS : 0;
    if (delay > 0) setTimeout(build, delay);
    else build();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
