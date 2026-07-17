# Staging Evidence

_This file records what has been proven and what still requires a staging environment. No real customer data is included._

## Proven locally (this branch)
- ✅ Syntax gate (`npm run check`) — all files parse.
- ✅ Unit tests (`npm test`) — 16/16 assertions pass (token HMAC, suppression rules, discount validity, no-slogan, config warnings).
- ✅ Offline render of all 4 drip stages — clean (no slogan, signed-token unsubscribe, no dead links, no unresolved tokens, discount hidden when disabled, postal address conditional).
- ✅ Repos left safe — WMIWCI-API concurrent worker's tree untouched; Leadtracking WIP preserved.

## NOT yet proven — requires staging DB + SendGrid sandbox (owner action)
The following scenarios are specified in `testing.md` but need a live Postgres + SendGrid test env:
1. Apply migration → columns + partial unique index exist.
2. New lead books before nurture → drip stops (`booked`).
3. Two workers process the same (lead, stage) → one provider send (idempotency).
4. Provider timeout → claim released → retry re-sends.
5. Signed `bounce`/`spamreport` webhook → suppression → next stage skipped.
6. One-click unsubscribe (GET + POST) blocks all further drip.
7. Expired/disabled discount → welcome cancelled, no phantom code.

## NOT verifiable without DNS/provider access (mark UNVERIFIED)
- SPF / DKIM / DMARC alignment on the sending domain.
- SendGrid Signed Event Webhook registration + real public-key signature.
- Seed-inbox cross-client rendering.

## Collection plan (when staging is available)
Capture: migration output, DB row snapshots (anonymized), queue/cron logs, SendGrid message ids, rendered HTML+text, and seed-inbox screenshots. Store under this file's directory as `staging-run-<date>/`.
