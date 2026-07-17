# Production Rollout (Leadtracking)

**Do not deploy to production yet.** Ship to staging, collect `staging-evidence.md`, then decide.

## Exact deployment order
1. **Set env** on the Railway API service (and the cron service):
   `DATABASE_URL`, `SENDGRID_API_KEY`, `PUBLIC_BASE_URL`, `MAIL_FROM`, `MAIL_REPLY_TO`,
   `UNSUB_SECRET` (generate a strong random value), `SENDGRID_WEBHOOK_PUBLIC_KEY`,
   `COMPANY_POSTAL_ADDRESS`, `DISCOUNT_*`, `BOOK_URL`, `SITE_URL`, `LEGAL_NAME`.
2. **Apply the migration** (additive, idempotent): `npm run db:migrate`.
   Verify: `leads.suppressed/bounced/complained` exist; `email_events_sent_uidx` exists.
3. **Deploy the API** service (`npm start`). Check `GET /health` → `warnings: []` (any warning = a blocker still open).
4. **Register the SendGrid Signed Event Webhook** → `https://<PUBLIC_BASE_URL>/api/webhooks/sendgrid`; enable bounce/dropped/spamreport/unsubscribe; paste the verification public key into `SENDGRID_WEBHOOK_PUBLIC_KEY`; redeploy.
5. **Confirm DNS** — SPF/DKIM/DMARC on the sending domain (see `deliverability.md`).
6. **Send one seed lead** end-to-end; confirm signed unsubscribe (GET+POST), suppression on a test bounce, and inbox render.
7. **Enable the weekly cron** service (`npm run cron:weekly`, `0 14 * * 1`).

## Feature flags / safe toggles
- `DISCOUNT_ACTIVE=false` → welcome (discount) stage is cancelled cleanly.
- `UNSUB_ALLOW_LEGACY=false` (default) → only signed unsubscribe tokens accepted.
- Cron service can be disabled independently (only the welcome fires without it).

## Production-readiness checklist
- [ ] Migration applied + indexes verified
- [ ] `/health` warnings empty (postal address, secrets, base URL all set)
- [ ] `UNSUB_SECRET` set (not the derived fallback)
- [ ] `SENDGRID_WEBHOOK_PUBLIC_KEY` set + webhook registered + a test event verified
- [ ] SPF/DKIM/DMARC verified
- [ ] Seed-inbox render across major clients
- [ ] Idempotency + suppression staging scenarios pass (`staging-evidence.md`)
- [ ] Cross-system suppression parity decided (shared-key store) — see `suppression-rules.md`
- [ ] Booking → `booked=TRUE` propagation to Leadtracking wired
