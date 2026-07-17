# Email Architecture

## Leadtracking (this repo) — post-hardening
```
POST /api/leads ──► leads upsert (dedupe lower(email)) ──► sendWelcome ─┐
weekly cron ──► dueLeads() SELECT (filters suppression) ──► sendStage ──┤
                                                                        ▼
                                        lib/campaign.sendStage(lead, stage)
                                        (0) discount-valid gate (stage 1)
                                        (1) suppression.check() — latest state
                                        (2) idempotency CLAIM (partial unique
                                            index on email_events sent rows)
                                        (3) render (lib/templates) + sendEmail
                                            (List-Unsubscribe one-click header)
                                        (4) advance followup_stage
                                                                        ▼
        SendGrid ──► delivery events ──► POST /api/webhooks/sendgrid (signed)
                                         ──► suppression.suppress() on
                                             bounce / dropped / spamreport /
                                             (group_)unsubscribe
```

### Modules
| File | Role |
|---|---|
| `lib/config.js` | **single source of truth** — identity, links, discount config + validity, secrets-presence, `configWarnings()` |
| `lib/suppression.js` | send guard — `evaluate()` (pure), `check()` (latest DB state), `suppress()` |
| `lib/unsub-token.js` | HMAC-SHA256 signed unsubscribe tokens (`sign`/`verify`, constant-time) |
| `lib/email.js` | SendGrid wrapper — from = config (no retired slogan), text part, List-Unsubscribe headers, categories |
| `lib/campaign.js` | the one place that sends stage N — guard + idempotency + render + advance |
| `lib/templates.js` | token render; `unsubscribeUrl()` (signed); discount via `config.discountForRender()` |
| `lib/brand.js` | palette + company fields sourced from `config` |
| `routes/track.js` | open/click + signed unsubscribe (GET) + one-click (POST) |
| `routes/webhooks.js` | SendGrid Event Webhook → suppression |
| `migrations/` + `scripts/migrate.js` | additive DDL runner |

### Data model additions (additive, idempotent)
- `leads`: `bounced`, `complained`, `suppressed`, `suppression_reason`, `suppressed_at`.
- `email_events`: partial unique index `(lead_id, email_number) WHERE event_type='sent'` → idempotency.
- `leads_sendable_idx` for the suppression-aware cron lookup.

## WMIWCI-API (not modified here — for the cross-system picture)
Two competing send paths for the same moments — BullMQ `email.worker.ts` (renders React templates, allowlist-gated) and `src/outbox/*` (historically bare HTML; the concurrent worker is consolidating). Prisma models: `Customer`, `Booking`, `EmailJob`, `Notification`, `Lead`. No email suppression/idempotency/unsubscribe route at trace time (`app/api/email/open` is the only email endpoint). The concurrent agent is implementing the same class of safeguards there.

## The cross-system boundary
Two providers, two DBs, two suppression stores. The only shared identity is the **email address**. Cross-system suppression must therefore key on `lower(email)` (see `suppression-rules.md`). No shared queue or config today; `lib/config.js` here mirrors the WMIWCI-API `_ui.tsx` locked palette + verified facts so the two do not drift.
