# Deployment: Railway Backend, Postgres, Cron

## Before you start
- Railway account · GitHub repo with this code pushed
- Gather your logo: `lead-system/frontend/logo-email.png`

> **Env var note:** `FROM_EMAIL` is `MAIL_FROM` (format: `Name <email@domain>`).

---

## 1. Railway Backend Deployment

### 1.1 Create the backend service
1. [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo** → pick your repo.
2. After it imports, open the service → **Settings → Source**:
   - **Root Directory:** `lead-system/backend`
   - **Branch:** your default branch
3. Railway auto-detects Node (Nixpacks) and reads `railway.json`.

### 1.2 Connect the backend folder
**GitHub (recommended):** every push auto-deploys.
**Railway CLI (direct):**
```bash
npm i -g @railway/cli && railway login
cd lead-system/backend
railway link          # select the project/service
railway up            # uploads + builds this folder
```

### 1.3 Start command
Already in `railway.json`: `npm start` (runs `server.js`).

### 1.4 Add environment variables
Service → **Variables** → **Raw Editor**:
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

### 1.5 PostgreSQL connection
See §2. Add the Postgres plugin first, then `DATABASE_URL=${{Postgres.DATABASE_URL}}` auto-resolves.

### 1.6 Get your public domain
Service → **Settings → Networking → Generate Domain**. Copy it and set as `PUBLIC_BASE_URL`.

### 1.7 Verify `/api/leads`
```bash
# Health
curl https://YOUR-BACKEND.up.railway.app/health
# -> {"ok":true,"service":"moving-leads-backend"}

# Capture a test lead
curl -X POST https://YOUR-BACKEND.up.railway.app/api/leads \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","utm_source":"google","device":"mobile"}'
# -> {"ok":true,"id":1,"discount_code":"MOVE10","discount_percent":10}
```

### 1.8 Test with Postman
- **POST** `https://YOUR-BACKEND.up.railway.app/api/leads`
- Body → raw → JSON (same payload above)
- Expect **201** (new) or **200** (returning)

### 1.9 Logs
- Dashboard: service → **Deployments → View Logs**
- CLI: `railway logs`
- Events are JSON lines: `{"level":"info","msg":"lead captured",...}`

---

## 2. Railway PostgreSQL Setup

### 2.1 Create the DB
In your project: **New → Database → Add PostgreSQL**. Railway auto-exposes `DATABASE_URL`.

### 2.2 Get the URL
Postgres service → **Variables → `DATABASE_URL`** (or **Connect**). The public URL is for your laptop; backend uses the internal reference.

### 2.3 Run `schema.sql`
**Option A — Railway CLI (easiest):**
```bash
cd lead-system/backend && npm install
railway link
railway run npm run db:init
# -> {"level":"info","msg":"schema applied OK"}
```

**Option B — Local:**
```bash
DATABASE_URL="postgresql://...public-url..." npm run db:init
```

**Option C — Dashboard:** Postgres → **Query** → paste `schema.sql` → **Run**.

### 2.4 Verify tables
```bash
railway connect Postgres
```
```sql
\dt                  -- expect: leads, email_events
\d leads             -- inspect columns
```

### 2.5 Test insert
```sql
INSERT INTO leads (email, utm_source, device, discount_claimed)
VALUES ('manual@test.com', 'direct', 'desktop', TRUE);
```

### 2.6 Test query
```sql
SELECT id, email, utm_source, device, booked, followup_stage, "timestamp"
FROM leads ORDER BY id DESC LIMIT 10;
```

### 2.7 Funnel view
```sql
SELECT * FROM lead_funnel;
-- total_leads | booked_leads | open_leads | unsubscribed_leads | booked_pct
```

---

## 3. Railway Cron Job Setup

Railway runs cron as a scheduled one-shot process.

### 3.1 Create the cron service
**New → Empty Service** (same repo, **Root Directory = `lead-system/backend`**).

### 3.2 Point to the cron script
Service → **Settings → Deploy → Custom Start Command:**
```
npm run cron:weekly
```
(maps to `node cron/weekly-followup.js`)

### 3.3 Schedule
**Settings → Cron Schedule:**
```
0 14 * * 1
```
(every Monday 14:00 UTC — adjust to your timezone).

Give this service the **same variables** as the backend. Use **Shared Variables**, or copy all of §1.4.

### 3.4 Test manually
```bash
cd lead-system/backend
railway run npm run cron:weekly
# -> "weekly follow-up cron START" ... "cron DONE" {sent,failed}
```

Quick test: set `FOLLOWUP_GAP_DAYS=0` temporarily so leads are "due" now. Run it, watch emails go out. Then reset to `7`.

### 3.5 Verify sending
Check a test lead's inbox. In the DB:
```sql
SELECT lead_id, email_number, event_type, created_at
FROM email_events ORDER BY id DESC LIMIT 20;   -- expect 'sent' rows
```

### 3.6 Logs
Dashboard: cron service → **Deployments → Logs** (or `railway logs`). Each run prints `sent` / `failed`.
