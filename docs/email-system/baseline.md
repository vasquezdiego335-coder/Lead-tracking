# Baseline — Email Production Readiness

_Recorded 2026-07-17 before any change. Read-only trace + branch setup only._

## Scope decision
The seven in-scope emails span **two independent repositories**:
- **WMIWCI-API** (`C:\WMIWCI-API`) — React Email `.tsx` templates, Resend, BullMQ + outbox, Prisma/Postgres. Owns `referral`, `review-request`, `abandoned-checkout` + the shared `_ui.tsx`.
- **Leadtracking** (`C:\Leadtracking`) — HTML drip templates, SendGrid, Express, `pg`/Postgres. Owns `email1`–`email4`.

**A live concurrent agent is actively hardening WMIWCI-API** (commits landing every few minutes: "Phase 8/9/10/11", including signed per-customer referral codes, footer split, four new lifecycle templates, multi-client compatibility). To avoid clobbering its uncommitted work, **this effort does not touch the WMIWCI-API working tree.** Owner-approved division (2026-07-17): **Leadtracking full plumbing + the cross-system layer + master docs.**

## Git state at baseline
| Repo | Branch (at start) | HEAD | Dirty files |
|---|---|---|---|
| Leadtracking | `feat/weekly-discord-report` | `b2f4269` | 5 (campaign.js + email1–4.html — pre-existing rebrand WIP) |
| WMIWCI-API (canonical) | `main` | `287ffc0e` | 4 untracked (marketing render scripts) — **not touched** |
| WMIWCI-API-fixes (email work) | `claude/critical-fixes` | `1b039ef2` | in-flight, **concurrent worker — not touched** |
| WMIWCI-email-review | (not a git repo) | — | review snapshot, source of the render pack |

**Working branch:** `claude/email-production-readiness` (Leadtracking). All 5 pre-existing dirty files were preserved (carried onto the branch; the retired-slogan fix improves that WIP rather than discarding it).

### Repo-copy drift (finding)
`C:\` holds **seven** WMIWCI-API copies (`-fix`, `-fixes`, `-hardening`, `-integration`, `- Copy`, `- Copy (2)`, canonical) on divergent branches with independent uncommitted work. The polished 16-template + `validation.ts` set exists only as commits on `-fixes/claude/critical-fixes` — **not on `main`** (main has 11 templates, no validation gate). There is no single source of truth for the WMIWCI-API email system. Consolidation is an owner action, tracked as a P0 org risk.

## Stack (Leadtracking)
- Node ≥18, CommonJS. Express 4, `pg` 8, `@sendgrid/mail` 8, `express-rate-limit`.
- No test framework — `npm run check` does `node --check` (syntax). Added `npm test` (offline unit runner).
- DB: Railway Postgres. Migrations were schema.sql-only (no migration runner) — added `migrations/` + `npm run db:migrate`.
- Deploy: Railway (API service + weekly cron service). Not currently deployed with live traffic (per prior audit).

## Baseline verification (Leadtracking, pre-change)
- `npm run check` → PASS (syntax).
- No email tests existed.

## Post-change verification (this branch)
- `npm run check` (extended to all new/edited files) → **PASS**.
- `npm test` (16 offline unit assertions: unsub-token 5, suppression 5, config 6) → **PASS**.
- Offline render of all 4 stages → no retired slogan, token-based unsubscribe, no `href="#"`, no unresolved `{{tokens}}`, discount hidden when disabled, postal address renders when set. → **PASS**.

## Pre-existing failures separated from this work
None introduced. The only baseline "gap" was the absence of email tests and a migration runner, both now added.
