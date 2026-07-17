# Testing

## What runs offline (no DB, no network) — all green
- `npm run check` — `node --check` syntax gate over server, cron, and every new/edited lib + route + script.
- `npm test` — `test/run.js`, 16 assertions:
  - **unsub-token** (5): sign/verify round-trip; string-id; tampered id rejected; garbage/empty/null rejected; **wrong-secret token rejected** (HMAC binding).
  - **suppression** (5): clean lead eligible; unsubscribed/complaint/bounce/suppressed all block; invalid email blocked; booked blocks promotional but allows transactional; null lead fails closed.
  - **config** (6): active no-window discount valid; expired invalid + renders null; not-yet-started invalid; disabled invalid; **no retired slogan** in brand/from; config warnings flag missing postal address.
- **Render verification** (offline harness): all 4 stages render with no retired slogan, signed-token unsubscribe (no `?lid=`), no `href="#"`, no unresolved `{{tokens}}`; discount hidden when disabled; postal address renders only when set.

## What needs a database (staging)
- Idempotency under concurrency: two `sendStage(lead, N)` racing → exactly one `sent` row + one provider call (relies on the partial unique index — apply the migration first).
- Suppression from webhook: POST a signed SendGrid `bounce`/`spamreport` payload → lead flagged, next `sendStage` skips.
- One-click unsubscribe: `POST /api/track/unsubscribe?t=<token>` → `unsubscribed=TRUE`, 200.
- Cron selection excludes suppressed/booked/unsubscribed.

## What needs live provider/DNS (cannot verify here)
- SPF/DKIM/DMARC alignment; SendGrid domain auth; webhook registration + signature with the real public key; seed-inbox render across Gmail/Apple/Outlook/Yahoo.

## Client compatibility
Templates are table-based, inline-styled, with a text/plain part (`email.js htmlToText`). Cross-client render (Gmail web/mobile, Apple Mail, iPhone, Outlook desktop/web, Yahoo, Android) is **UNVERIFIED** — needs a seed-inbox pass (e.g. Litmus/Email on Acid or manual). No JS, no forms, no unsafe protocols in output (verified by render scan).
