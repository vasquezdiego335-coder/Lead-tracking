# Moving-Company Lead Tracking + Email Automation

A complete, self-contained system:

- **Popup** ("Get 10% Off Your Move") that captures emails + marketing attribution
- **API** (Railway/Node) that validates + stores leads in PostgreSQL
- **Automated email drip** (welcome email instantly + weekly follow-ups)
- **Open/click tracking**, GA4 event tracking, and unsubscribe handling

Everything is senior-friendly (large text, high contrast), mobile-simple, and
professional. This lives in `lead-system/` and is **independent** of the rest of
the repo (it's its own frontend + backend deployment).

> **Full setup + testing steps:** see [`DEPLOYMENT.md`](DEPLOYMENT.md).

---

## File map

```
lead-system/
├── frontend/                 # → Vercel (static)
│   ├── index.html            # demo page (shows the popup + tagged buttons)
│   ├── config.js             # EDIT: API URL, GA4 ID, brand colors, timing
│   ├── analytics.js          # GA4 loader + event tracking
│   ├── popup.css             # senior-friendly, high-contrast styles
│   ├── popup.js              # popup logic: UTM capture, POST, GA4 events
│   └── vercel.json
│
├── backend/                  # → Railway (Node + Express + PostgreSQL)
│   ├── server.js             # API entry: /health, /api/leads, /api/track, /api/admin
│   ├── db.js                 # PostgreSQL pool
│   ├── schema.sql            # leads + email_events tables (run once)
│   ├── railway.json          # Railway build/deploy config
│   ├── .env.example          # every environment variable, annotated
│   ├── routes/
│   │   ├── leads.js          # POST /api/leads (capture + validate + welcome email)
│   │   ├── track.js          # open pixel, click redirect, unsubscribe
│   │   └── admin.js          # mark-booked + stats (token-protected)
│   ├── lib/
│   │   ├── brand.js          # EDIT: colors, logo, company details
│   │   ├── email.js          # Nodemailer transport + reusable sendEmail()
│   │   ├── templates.js      # renders emailN.html + injects tracking
│   │   ├── campaign.js       # "send stage N to lead" (used by API + cron)
│   │   ├── validate.js       # email validation + input hygiene
│   │   └── logger.js         # structured JSON logging
│   ├── templates/            # 4 branded HTML emails (inline CSS)
│   │   ├── email1.html       # Thanks for signing up — here's your 10% off
│   │   ├── email2.html       # Are you ready to book your move?
│   │   ├── email3.html       # Your 10% discount is still active
│   │   └── email4.html       # We can schedule your move today
│   ├── cron/
│   │   └── weekly-followup.js # weekly drip runner (Railway cron)
│   └── scripts/
│       ├── init-db.js        # npm run db:init  (apply schema.sql)
│       └── test-email.js     # npm run smtp:test -- you@ex.com 1
│
├── README.md                 # this file
└── DEPLOYMENT.md             # step-by-step deploy + test guide
```

---

## How the flow works

```
Visitor lands ──► popup shows immediately
   │                    │
   │ clicks X           │ enters email + submits
   ▼                    ▼
close (GA4 only)   POST /api/leads ──► validate ──► store in PostgreSQL
                        │                              (utm/referrer/landing/
                        │                               device/timestamp/
                        │                               discount_claimed=true)
                        └──► send Email 1 (welcome) instantly

Weekly cron ──► finds unbooked, un-unsubscribed leads whose last email was
                ≥7 days ago ──► sends the next email (2 → 3 → 4) ──► logs results

Lead books ──► PATCH /api/admin/leads/:id/booked ──► emails stop
```

---

## Where to plug in your own values

| Thing | File | What to change |
|---|---|---|
| Backend URL, GA4 ID, popup colors | `frontend/config.js` | `API_URL`, `GA4_ID`, `BRAND` |
| Brand colors + logo + phone (emails) | `backend/lib/brand.js` *(or env vars)* | `BRAND_*`, `LOGO_URL`, `COMPANY_*` |
| Discount code / % | env `DISCOUNT_CODE` / `DISCOUNT_PERCENT` | |
| Email copy | `backend/templates/email{1..4}.html` | edit freely — tokens stay `{{...}}` |
| SMTP + DB + CORS | Railway Variables | see `.env.example` |

---

## Architecture decisions (and where DeepSeek can help)

A few choices worth knowing about — and, per your note, good candidates to also
sanity-check against **DeepSeek** for a second perspective:

1. **Node.js (not Python).** Your frontend is already JS and you mentioned
   Nodemailer, so one language end-to-end keeps it simple. The same design ports
   cleanly to FastAPI + SQLAlchemy if you ever prefer Python.

2. **Welcome email sent by the API; follow-ups by the weekly cron.** This is the
   standard "instant confirmation + slow drip" pattern. *DeepSeek prompt idea:*
   *"For a moving company, what drip timing + message sequence maximizes booking
   conversion without feeling pushy?"* — then adjust `FOLLOWUP_GAP_DAYS` and the
   template copy.

3. **De-dupe by email (upsert).** Repeat submitters refresh their attribution but
   never restart the drip, so no one gets emailed twice for the same signup.

4. **Client-side GA4 tracking.** Simple and standard. If ad-blockers become a
   concern, server-side GA4 (Measurement Protocol) is the upgrade path —
   *a good DeepSeek/architecture question when your volume grows.*

5. **Email deliverability > everything.** The code is correct; inbox placement
   depends on SPF/DKIM + sender reputation. *DeepSeek prompt idea:* *"Checklist to
   keep transactional + marketing email out of spam for a small business on
   SendGrid."*

See `DEPLOYMENT.md` for the full deploy + test walkthrough.
