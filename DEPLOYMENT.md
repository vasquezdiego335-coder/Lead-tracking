# Ship It — Complete End-to-End Deployment Guide

Everything to take `lead-system/` live: **backend + PostgreSQL + cron on Railway**,
**frontend on Vercel**, **GA4**, **SMTP**, and full testing.

All paths are relative to the repo. The backend lives in `lead-system/backend`,
the frontend in `lead-system/frontend`.

**Before you start, gather:**
- Railway account · Vercel account · a GitHub repo with this code pushed
- An SMTP provider (SendGrid / Mailgun / Gmail / Outlook — §4)
- A GA4 Measurement ID (`G-XXXXXXX` — §6)
- Your logo is already built: `lead-system/frontend/logo-email.png`

> **Env var naming note:** you mentioned `FROM_EMAIL`. In this codebase that
> variable is **`MAIL_FROM`** (format: `Name <email@domain>`). Everywhere below
> uses `MAIL_FROM`.

---

## 1. Railway Backend Deployment

### 1.1 Create the backend service
1. [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo** → pick your repo.
2. After it imports, open the service → **Settings → Source**:
   - **Root Directory:** `lead-system/backend`
   - **Branch:** your default branch
3. Railway auto-detects Node (Nixpacks) and reads [`railway.json`](backend/railway.json).

### 1.2 Connect the backend folder (two ways)
- **GitHub (recommended):** every push auto-deploys. Root dir = `lead-system/backend` (above).
- **Railway CLI (direct upload):**
  ```bash
  npm i -g @railway/cli
  railway login
  cd lead-system/backend
  railway link          # select the project/service
  railway up            # uploads + builds this folder
  ```

### 1.3 Set the start command
Already defined in [`railway.json`](backend/railway.json) → `npm start` (runs `server.js`).
Nothing to do unless you want to override it in **Settings → Deploy → Custom Start Command**.

### 1.4 Add environment variables
Service → **Variables** → **Raw Editor**, paste and edit (full annotated list in
[`backend/.env.example`](backend/.env.example)):

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
PORT=3000
ALLOWED_ORIGINS=https://YOUR-SITE.vercel.app,https://www.YOUR-DOMAIN.com
RATE_LIMIT_PER_MIN=20
PUBLIC_BASE_URL=https://YOUR-BACKEND.up.railway.app
DISCOUNT_CODE=MOVE10
DISCOUNT_PERCENT=10
BOOK_URL=https://YOUR-SITE.com/book
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASS=YOUR_SMTP_KEY
MAIL_FROM=We Move It. We Clear It. <hello@YOUR-DOMAIN.com>
MAIL_REPLY_TO=hello@YOUR-DOMAIN.com
FOLLOWUP_GAP_DAYS=7
ADMIN_TOKEN=make-this-a-long-random-string
LOGO_URL=https://YOUR-SITE.vercel.app/logo-email.png
COMPANY_NAME=We Move It. We Clear It.
COMPANY_PHONE=(555) 123-4567
COMPANY_PHONE_RAW=+15551234567
COMPANY_ADDRESS=Your City, ST
```
> `${{Postgres.DATABASE_URL}}` is Railway's reference syntax — it auto-fills once
> you add the Postgres plugin (§2). `PUBLIC_BASE_URL` is set after §1.6.

### 1.5 Connect the PostgreSQL database
See §2 — add the Postgres plugin, then the `DATABASE_URL` reference above resolves automatically.

### 1.6 Generate the public domain
Service → **Settings → Networking → Generate Domain**. Copy it (e.g.
`https://leads-backend.up.railway.app`) and set it as `PUBLIC_BASE_URL`.

### 1.7 Run the schema
See §2.3.

### 1.8 Verify `/api/leads`
```bash
# Health first
curl https://YOUR-BACKEND.up.railway.app/health
# -> {"ok":true,"service":"moving-leads-backend"}

# Capture a test lead
curl -X POST https://YOUR-BACKEND.up.railway.app/api/leads \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","utm_source":"google","utm_medium":"cpc","utm_campaign":"spring","utm_content":"ad1","device":"mobile","referrer":"https://google.com","landing_page":"https://your-site.com/?utm_source=google"}'
# -> {"ok":true,"id":1,"discount_code":"MOVE10","discount_percent":10}
```

### 1.9 Test with Postman
- **POST** `https://YOUR-BACKEND.up.railway.app/api/leads`
- Body → **raw → JSON**, same payload as above.
- Expect **201** (new) or **200** (returning email). Invalid email → **400** `{"ok":false,"error":"invalid_email"}`.

### 1.10 Confirm logs, errors, success
- Dashboard: service → **Deployments → View Logs** (live).
- CLI: `railway logs`
- Every event is one JSON line, e.g.
  `{"t":"...","level":"info","msg":"lead captured","meta":{"id":1,"inserted":true,...}}`
- Errors log at `level":"error"` (e.g. `lead insert failed`, `smtp accepted`).

---

## 2. Railway PostgreSQL Setup

### 2.1 Create the PostgreSQL service
In your project: **New → Database → Add PostgreSQL**. Railway provisions it and
exposes `DATABASE_URL` (referenced by the backend as `${{Postgres.DATABASE_URL}}`).

### 2.2 Copy the DATABASE_URL
Postgres service → **Variables → `DATABASE_URL`** (or **Connect** tab). Use the
**public** URL for running commands from your laptop; the backend uses the
internal reference automatically. `db.js` already enables SSL for Railway.

### 2.3 Run `schema.sql` (three options)
- **A — Railway CLI (easiest):** injects the DB URL for you.
  ```bash
  cd lead-system/backend
  npm install
  railway link                      # link to the project
  railway run npm run db:init       # applies backend/schema.sql
  # -> {"level":"info","msg":"schema applied OK"}
  ```
- **B — Local with the public URL:**
  ```bash
  cd lead-system/backend && npm install
  DATABASE_URL="postgresql://...public-url..." npm run db:init
  ```
- **C — Dashboard:** Postgres → **Query** tab → paste all of
  [`backend/schema.sql`](backend/schema.sql) → **Run**.

### 2.4 Verify tables exist
```bash
railway connect Postgres        # opens psql
```
```sql
\dt                              -- expect: leads, email_events
\d leads                         -- inspect columns
```
Or use the Postgres **Data** tab in the dashboard.

### 2.5 Test an insert
```sql
INSERT INTO leads (email, utm_source, device, discount_claimed)
VALUES ('manual@test.com', 'direct', 'desktop', TRUE);
```

### 2.6 Test queries
```sql
SELECT id, email, utm_source, device, booked, followup_stage, "timestamp"
FROM leads ORDER BY id DESC LIMIT 10;
```

### 2.7 Check the funnel view
```sql
SELECT * FROM lead_funnel;
-- total_leads | booked_leads | open_leads | unsubscribed_leads | booked_pct
```

---

## 3. Railway Cron Job Setup (weekly follow-ups)

Railway runs cron as a scheduled one-shot process.

### 3.1 Create the cron service
**New → Empty Service** (or **New → GitHub Repo** again), same repo,
**Root Directory = `lead-system/backend`**.

### 3.2 Point it at the cron script
That service → **Settings → Deploy → Custom Start Command:**
```
npm run cron:weekly
```
(maps to `node cron/weekly-followup.js` — see [`backend/cron/weekly-followup.js`](backend/cron/weekly-followup.js))

### 3.3 Set the weekly schedule
Same **Settings** panel → **Cron Schedule:**
```
0 14 * * 1
```
(every Monday 14:00 UTC — adjust to your timezone). Give this service the **same
variables** as the backend (use Railway **Shared Variables**, or copy the block
from §1.4 — it needs `DATABASE_URL`, all `SMTP_*`, `MAIL_FROM`, `PUBLIC_BASE_URL`,
`FOLLOWUP_GAP_DAYS`, and brand vars).

### 3.4 Test the cron manually
```bash
cd lead-system/backend
railway run npm run cron:weekly
# -> "weekly follow-up cron START" ... "leads due for follow-up" {count} ... "cron DONE" {sent,failed}
```
Quick full-loop test: temporarily set `FOLLOWUP_GAP_DAYS=0` so existing leads are
"due" now, run it, watch emails go out, then set it back to `7`.

### 3.5 Verify email sending
Check the inbox of a test lead. In the DB:
```sql
SELECT lead_id, email_number, event_type, created_at
FROM email_events ORDER BY id DESC LIMIT 20;   -- expect 'sent' rows
```

### 3.6 Check cron logs
Dashboard: cron service → **Deployments → Logs**, or `railway logs`. Each run
prints a summary line with `sent` / `failed` counts.

---

## 4. SMTP Email Sending Setup

### 4.1 Choosing a provider
| Provider | Best for | Notes |
|---|---|---|
| **SendGrid** | Recommended (marketing + transactional) | Free tier; `SMTP_USER=apikey`, pass = API key |
| **Mailgun** | Good deliverability, EU option | Domain verification required |
| **Gmail** | Testing only | Needs an **App Password** (2FA on); low daily limits |
| **Outlook/365** | Small volume | `smtp.office365.com:587`; app password |

> **Deliverability > code.** Whichever you pick, verify your sending domain
> (SPF + DKIM) in their dashboard, or emails land in spam.

### 4.2 Set the SMTP variables
On Railway (backend **and** cron services):
```
SMTP_HOST=smtp.sendgrid.net     # Gmail: smtp.gmail.com | Outlook: smtp.office365.com | Mailgun: smtp.mailgun.org
SMTP_PORT=587                   # 587 STARTTLS (default) or 465 TLS
SMTP_USER=apikey                # Gmail/Outlook: your full email address
SMTP_PASS=YOUR_KEY_OR_APP_PASSWORD
MAIL_FROM=We Move It. We Clear It. <hello@YOUR-DOMAIN.com>   # this is your "FROM_EMAIL"
MAIL_REPLY_TO=hello@YOUR-DOMAIN.com
```
Code: transport in [`backend/lib/email.js`](backend/lib/email.js) (`secure` auto-set for port 465).

### 4.3 Test a single email
```bash
cd lead-system/backend
railway run npm run smtp:test -- you@example.com 1   # template 1 (welcome)
railway run npm run smtp:test -- you@example.com 4   # template 4 (final CTA)
```
Script: [`backend/scripts/test-email.js`](backend/scripts/test-email.js). It
verifies the transport, then sends. Check desktop + phone rendering (logo, colors, buttons).

### 4.4 Verify tracking pixel + click tracking
- **Open pixel:** open the test email (allow images) → a row appears:
  ```sql
  SELECT * FROM email_events WHERE event_type='open' ORDER BY id DESC LIMIT 5;
  ```
- **Click:** click the **Book Your Move** button. It routes through
  `GET /api/track/click` (records a `click` row), then 302-redirects to `BOOK_URL`.
  ```sql
  SELECT * FROM email_events WHERE event_type='click' ORDER BY id DESC LIMIT 5;
  ```
  Endpoints: [`backend/routes/track.js`](backend/routes/track.js).

### 4.5 Confirm unsubscribe works
Click **Unsubscribe** in any email footer → hits
`GET /api/track/unsubscribe?lid=<id>` → shows the confirmation page and sets the flag:
```sql
SELECT id, email, unsubscribed FROM leads WHERE unsubscribed = TRUE;
```
Unsubscribed leads are skipped by the cron forever.

---

## 5. Vercel Frontend Deployment

You have two paths. **A** = deploy the standalone `frontend/` (fastest to test).
**B** = embed the popup into your existing site.

### 5.1A Deploy the frontend folder
1. [vercel.com](https://vercel.com) → **Add New → Project** → import the repo.
2. **Root Directory:** `lead-system/frontend` · **Framework Preset:** **Other** (static).
3. **Deploy.** Your logo is served at `https://YOUR-SITE.vercel.app/logo-email.png`.

### 5.1B Embed into your real website
Copy these 4 files into your site's public/static folder:
`frontend/config.js`, `frontend/analytics.js`, `frontend/popup.css`, `frontend/popup.js`
(plus `frontend/logo-email.png` if you want it hosted here). Add to every page,
**in this order**, before `</body>`:
```html
<link rel="stylesheet" href="/popup.css" />
<script src="/config.js"></script>
<script src="/analytics.js"></script>
<script src="/popup.js"></script>
```

### 5.2 Configure the frontend (env-equivalent)
This is a static site, so config lives in [`frontend/config.js`](frontend/config.js) — edit it:
```js
API_URL: 'https://YOUR-BACKEND.up.railway.app/api/leads',
GA4_ID:  'G-XXXXXXX',
```
(If you prefer Vercel **Environment Variables** with a build step, wire them into
`config.js` at build time — but editing the file directly is simplest for static.)

Then set **`ALLOWED_ORIGINS`** on Railway to your Vercel domain(s) so the browser
POST is allowed (CORS — §8.1). Redeploy the backend after changing it.

### 5.3 Test the popup
Open the site → popup appears immediately. Click **X** → closes. Enter a bad
email → inline error. Enter a good email → success message + a row in `leads`.
(Reload won't re-show it — clear `moveit_lead_*` in DevTools → Application → Local
Storage to test again.)

### 5.4 Test UTM capture
Visit with query params:
```
https://YOUR-SITE.vercel.app/?utm_source=facebook&utm_medium=cpc&utm_campaign=summer&utm_content=v1
```
Submit, then:
```sql
SELECT email, utm_source, utm_medium, utm_campaign, utm_content, referrer, landing_page, device
FROM leads ORDER BY id DESC LIMIT 1;   -- expect facebook/cpc/summer/v1
```

### 5.5 Test GA4 events
See §6.4.

---

## 6. GA4 Setup

### 6.1 Create a GA4 property
[analytics.google.com](https://analytics.google.com) → **Admin → Create Property**
→ add a **Web** data stream for your site URL.

### 6.2 Get the Measurement ID
**Admin → Data Streams → (your web stream) → Measurement ID** = `G-XXXXXXX`.

### 6.3 Add GA4 to the site
Put the ID in [`frontend/config.js`](frontend/config.js) → `GA4_ID`.
[`frontend/analytics.js`](frontend/analytics.js) loads gtag automatically — no
manual `<script>` needed.

### 6.4 Verify events
Open **GA4 → Admin → DebugView** (or **Reports → Realtime**), then use the site.
These fire:

| Event | Trigger |
|---|---|
| `popup_open` | popup shows |
| `email_submit` | successful submit |
| `popup_close` | X / backdrop / ESC |
| `book_move_click` | element with `data-ga-event="book_move_click"` |
| `call_text_click` | `data-ga-event="call_text_click"` |
| `pricing_page_view` | page with `<body data-page="pricing">` |
| `reviews_click` | `data-ga-event="reviews_click"` |

**Tag your real buttons** (examples in [`frontend/index.html`](frontend/index.html)):
```html
<a href="/book"   data-ga-event="book_move_click">Book Your Move</a>
<a href="tel:+15551234567" data-ga-event="call_text_click">Call / Text</a>
<div id="reviews" data-ga-event="reviews_click"> ... </div>
<body data-page="pricing"> <!-- on your pricing page --> </body>
```

---

## 7. Full End-to-End Testing Checklist

Run top to bottom once before going live:

- [ ] **Popup shows** immediately on the Vercel site.
- [ ] **Email submit** → success message → new row in `leads` (`SELECT ... ORDER BY id DESC`).
- [ ] **Backend storage** → UTM/referrer/landing/device/timestamp all populated (§5.4).
- [ ] **Welcome email** (template 1) arrives instantly after submit.
- [ ] **Weekly drip** → `railway run npm run cron:weekly` with `FOLLOWUP_GAP_DAYS=0`
      sends the next stage; `email_events` gets `sent` rows; `followup_stage` advances.
- [ ] **Unsubscribe** → click footer link → `unsubscribed=TRUE`; cron skips them.
- [ ] **Booked stops emails:**
      ```bash
      curl -X PATCH https://YOUR-BACKEND.up.railway.app/api/admin/leads/1/booked \
        -H "x-admin-token: YOUR_ADMIN_TOKEN"
      ```
      then confirm cron no longer emails that lead (`booked=TRUE` is excluded).
- [ ] **Tracking pixel** → open an email → `open` row in `email_events`.
- [ ] **Click tracking** → click a CTA → `click` row + redirect to `BOOK_URL`.
- [ ] **Funnel stats:**
      ```bash
      curl https://YOUR-BACKEND.up.railway.app/api/admin/stats -H "x-admin-token: YOUR_ADMIN_TOKEN"
      ```
- [ ] **GA4** → all 7 events visible in DebugView.

---

## 8. Production Hardening

### 8.1 Secure CORS
Set `ALLOWED_ORIGINS` to your exact domains (comma-separated) — never leave it
blank in production. Enforced in [`backend/server.js`](backend/server.js); a
disallowed origin gets **403 `origin_not_allowed`**.

### 8.2 Rate limiting
`POST /api/leads` is limited to `RATE_LIMIT_PER_MIN` (default 20/min/IP) via
`express-rate-limit`. `trust proxy` is on so Railway's real client IP is used.
Lower it if you see abuse.

### 8.3 Secure SMTP
- Use an **API key**, not your mailbox password (SendGrid/Mailgun).
- Verify **SPF + DKIM** on your domain.
- Keep the **unsubscribe** link (built in; required by CAN-SPAM).
- A send failure is logged and never crashes the request or cron
  ([`backend/lib/campaign.js`](backend/lib/campaign.js)).

### 8.4 Secure environment variables
- Only in Railway/Vercel dashboards — **never commit `.env`** (`.gitignore` covers it).
- `ADMIN_TOKEN` = long random string; rotate if leaked.
- Postgres uses SSL by default (`db.js`).

### 8.5 Monitor logs
Structured JSON logs ([`backend/lib/logger.js`](backend/lib/logger.js)) via
`railway logs`. Watch for `level":"error"`. Optional: add a log drain
(Railway → Observability) to Datadog/Logtail.

### 8.6 Handle errors
Already built in: input validation (400), central error handler (500), CORS 403,
DB failures caught per-route, email failures recorded to `email_events` as
`error`. `/health` fails loudly if the DB is unreachable.

### 8.7 Scale Railway if needed
- Vertical: service → **Settings → Resources** (raise CPU/RAM).
- DB pool: `PG_POOL_MAX` (default 10) — keep below your Postgres connection limit.
- Postgres: upgrade the plan; enable **backups** once you have real leads.
- SMTP throughput: raise `SEND_THROTTLE_MS` for large lists to respect provider limits.

---

## Architecture notes & where DeepSeek can help

- **Cron as a separate service** keeps the always-on API and the weekly batch
  independent (a batch crash can't take down lead capture). *DeepSeek prompt:*
  *"Trade-offs of a separate cron service vs. in-process node-cron on Railway for
  a weekly email batch?"*
- **Drip timing (`FOLLOWUP_GAP_DAYS`) + copy** drives conversion most. *DeepSeek
  prompt:* *"Best follow-up cadence + messaging for a moving-company 10%-off lead
  that hasn't booked, without being pushy?"*
- **Deliverability** is the #1 risk. *DeepSeek prompt:* *"SPF/DKIM/DMARC + warm-up
  checklist to keep a small business's SendGrid email out of spam."*
- **Scaling** past ~50k leads: consider batching the cron query and a dedicated
  ESP API (SendGrid API vs raw SMTP). *DeepSeek prompt:* *"When to move from SMTP
  to a provider's HTTP API for bulk sending, and how to paginate a large drip?"*
```
