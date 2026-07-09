# Deployment: SMTP, Testing & Hardening

---

## 4. SMTP Email Sending Setup

### 4.1 Choose a provider
| Provider | Best for | Notes |
|---|---|---|
| **SendGrid** | Recommended | Free tier; `SMTP_USER=apikey`, pass = API key |
| **Mailgun** | Good deliverability | Domain verification required |
| **Gmail** | Testing only | Needs **App Password** (2FA on); low limits |
| **Outlook/365** | Small volume | `smtp.office365.com:587`; app password |

**Deliverability > code.** Verify SPF + DKIM on your domain or emails land in spam.

### 4.2 Set the SMTP variables
On Railway (backend **and** cron services):
```
SMTP_HOST=smtp.sendgrid.net     # Gmail: smtp.gmail.com | Outlook: smtp.office365.com
SMTP_PORT=587                   # 587 STARTTLS or 465 TLS
SMTP_USER=apikey                # Gmail/Outlook: your full email address
SMTP_PASS=YOUR_KEY_OR_APP_PASSWORD
MAIL_FROM=We Move It. We Clear It. <hello@YOUR-DOMAIN.com>
MAIL_REPLY_TO=hello@YOUR-DOMAIN.com
```

### 4.3 Test a single email
```bash
cd lead-system/backend
railway run npm run smtp:test -- you@example.com 1   # template 1 (welcome)
railway run npm run smtp:test -- you@example.com 4   # template 4 (final CTA)
```
Check desktop + phone rendering (logo, colors, buttons).

### 4.4 Verify tracking pixel + click
- **Open pixel:** open the test email (allow images) → row appears:
  ```sql
  SELECT * FROM email_events WHERE event_type='open' ORDER BY id DESC LIMIT 5;
  ```
- **Click:** click **Book Your Move** → routes through `/api/track/click` (logs click), then 302 to `BOOK_URL`:
  ```sql
  SELECT * FROM email_events WHERE event_type='click' ORDER BY id DESC LIMIT 5;
  ```

### 4.5 Confirm unsubscribe
Click **Unsubscribe** in email footer → sets the flag:
```sql
SELECT id, email, unsubscribed FROM leads WHERE unsubscribed = TRUE;
```
Unsubscribed leads are skipped by cron forever.

---

## 7. Full End-to-End Testing Checklist

Run top to bottom before going live:

- [ ] **Popup shows** immediately on the site.
- [ ] **Email submit** → success → new row in `leads`.
- [ ] **Backend storage** → UTM/referrer/landing/device all populated.
- [ ] **Welcome email** arrives instantly.
- [ ] **Weekly drip:** set `FOLLOWUP_GAP_DAYS=0`, run cron, emails send, `followup_stage` advances.
- [ ] **Unsubscribe** → footer link → `unsubscribed=TRUE` → cron skips them.
- [ ] **Booked stops emails:**
  ```bash
  curl -X PATCH https://YOUR-BACKEND.up.railway.app/api/admin/leads/1/booked \
    -H "x-admin-token: YOUR_ADMIN_TOKEN"
  ```
  Confirm cron skips that lead.
- [ ] **Tracking pixel** → open email → `open` row in `email_events`.
- [ ] **Click tracking** → click CTA → `click` row + redirect.
- [ ] **Funnel stats:**
  ```bash
  curl https://YOUR-BACKEND.up.railway.app/api/admin/stats \
    -H "x-admin-token: YOUR_ADMIN_TOKEN"
  ```
- [ ] **GA4** → all 7 events visible in DebugView.

---

## 8. Production Hardening

### 8.1 Secure CORS
Set `ALLOWED_ORIGINS` to your exact domains (comma-separated) — never blank.
Disallowed origin gets **403 `origin_not_allowed`**.

### 8.2 Rate limiting
`POST /api/leads` limited to `RATE_LIMIT_PER_MIN` (default 20/min/IP) via `express-rate-limit`.
Lower it if you see abuse.

### 8.3 Secure SMTP
- Use **API key**, not mailbox password (SendGrid/Mailgun).
- Verify **SPF + DKIM** on your domain.
- Keep the **unsubscribe** link (required by CAN-SPAM).
- Send failures are logged, never crash the API or cron.

### 8.4 Secure environment variables
- Only in Railway/Vercel dashboards — **never commit `.env`**.
- `ADMIN_TOKEN` = long random string; rotate if leaked.
- Postgres uses SSL by default.

### 8.5 Monitor logs
Structured JSON via `railway logs`. Watch for `"level":"error"`.
Optional: add a log drain (Railway → Observability) to Datadog/Logtail.

### 8.6 Error handling
Built in: input validation (400), central error handler (500), CORS 403,
DB failures caught, email failures recorded. `/health` fails if DB is down.

### 8.7 Scale Railway
- **Vertical:** service → Settings → Resources (raise CPU/RAM).
- **DB pool:** `PG_POOL_MAX=10` (default) — keep below your Postgres limit.
- **Postgres:** upgrade plan, enable backups once you have real leads.
- **SMTP throughput:** raise `SEND_THROTTLE_MS` for large lists to respect provider limits.

---

## Architecture notes & DeepSeek prompts

- **Cron as a separate service** keeps API and batch independent (batch crash can't down lead capture).
  *"Trade-offs of separate cron service vs. in-process node-cron on Railway?"*

- **Drip timing + copy** drives conversion most.
  *"Best follow-up cadence + messaging for a moving-company 10%-off lead, without being pushy?"*

- **Deliverability** is the #1 risk.
  *"SPF/DKIM/DMARC + warm-up checklist to keep small business email out of spam."*

- **Scaling** past ~50k leads: consider batching + ESP API (not raw SMTP).
  *"When to move from SMTP to provider's HTTP API for bulk sending?"*
