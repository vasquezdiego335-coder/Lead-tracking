# Template Variables (Leadtracking)

Tokens are `{{NAME}}`, substituted by `lib/templates.renderEmail(stage, lead)`. An empty value renders empty (never a placeholder). Source of truth: `lib/config.js` + `lib/brand.js`.

| Token | Source | Notes |
|---|---|---|
| `{{COMPANY_NAME}}` | `config.BRAND_NAME` | "Move It Clear It" — never the retired slogan |
| `{{COMPANY_PHONE}}` / `{{COMPANY_PHONE_RAW}}` | `config.PHONE_*` | display `862-640-0625` / `tel:+18626400625` |
| `{{COMPANY_ADDRESS}}` | `config.POSTAL_ADDRESS` | **env-only**; empty until owner sets `COMPANY_POSTAL_ADDRESS` (CAN-SPAM) |
| `{{SUPPORT_EMAIL}}` | `config.SUPPORT_EMAIL` | `hello@moveitclearit.com` |
| `{{DISCOUNT_CODE}}` / `{{DISCOUNT_PERCENT}}` | `config.discountForRender()` | **empty when the offer is invalid** (disabled/expired/not-started) |
| `{{BOOK_URL}}` / `{{SITE_URL}}` | tracked redirect → `config.BOOK_URL`/`SITE_URL` | click-tracked |
| `{{CALL_URL}}` | `tel:` + `config.PHONE_RAW` | |
| `{{UNSUBSCRIBE_URL}}` | `templates.unsubscribeUrl(leadId)` | **signed HMAC token**, not `?lid=` |
| `{{TRACKING_PIXEL}}` | open pixel | |
| `{{YEAR}}` | current year | |
| `{{BRAND_*}}` palette | `brand.js` | locked palette |

## Environment variables (Leadtracking)
| Var | Purpose | Default / status |
|---|---|---|
| `DATABASE_URL` | Postgres | required |
| `SENDGRID_API_KEY` | provider | required |
| `PUBLIC_BASE_URL` | this backend's public URL (links) | **required** — dead links without it |
| `MAIL_FROM` | from address | defaults to `config.FROM` (brand name) |
| `MAIL_REPLY_TO` | reply-to | defaults to support email |
| `UNSUB_SECRET` | unsubscribe token HMAC | ⚠️ falls back to a key derived from `SENDGRID_API_KEY` |
| `SENDGRID_WEBHOOK_PUBLIC_KEY` | webhook signature | ⚠️ unset ⇒ events processed UNVERIFIED |
| `COMPANY_POSTAL_ADDRESS` | CAN-SPAM address | ⚠️ **unset ⇒ non-compliant** |
| `DISCOUNT_CODE` / `DISCOUNT_PERCENT` | offer | `MOVE10` / `10` |
| `DISCOUNT_ACTIVE` / `DISCOUNT_STARTS_AT` / `DISCOUNT_EXPIRES_AT` | offer validity window | active / — / — |
| `DISCOUNT_TERMS_URL` | offer terms | — |
| `BOOK_URL` / `SITE_URL` | destinations | `moveitclearit.com` |
| `LEGAL_NAME` | legal entity | ⚠️ defaults to public brand name |
| `UNSUB_ALLOW_LEGACY` | accept old `?lid=` unsubscribe | default **off** |
| `FOLLOWUP_GAP_DAYS` / `SEND_THROTTLE_MS` | drip cadence | 7 / 250 |
