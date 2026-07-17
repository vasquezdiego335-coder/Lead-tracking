# Current Email Inventory (traced, both systems)

_2026-07-17. Traced from code, not assumed from exported HTML._

## Systems
| # | System | Provider | Renderer | DB | Queue/Trigger | Suppression |
|---|---|---|---|---|---|---|
| 1 | WMIWCI-API transactional | Resend | React Email `.tsx` (`@react-email/render`) | Prisma/Postgres | BullMQ `email.worker.ts` (allowlist) + `src/outbox/*` | **none for email** (SMS STOP only) — being addressed by concurrent worker |
| 2 | Leadtracking drip | SendGrid Web API | HTML token templates (`{{TOKEN}}`) | `pg`/Postgres | `sendWelcome` on `POST /api/leads` + `cron/weekly-followup.js` | **now full** (this work) |
| 3 | email-marketing/dist (WMIWCI-API) | — | static HTML asset library | — | **not wired to any trigger** | n/a |

## The seven in-scope emails
### WMIWCI-API (owned by the concurrent agent — NOT modified here)
| File | Trigger | Class | Notes at trace time |
|---|---|---|---|
| `abandoned-checkout.tsx` | started booking, no deposit | promotional | `checkoutUrl='#'` default fed to CTA; not in `REQUIRED_FIELDS`; unconditional "Your date is still available" / "before someone else takes the slot"; date-only TZ off-by-one (`new Date('YYYY-MM-DD')` + `America/New_York`) |
| `review-request.tsx` | post-move review ask | promotional | `googleReviewUrl='#'` default; IS in `REQUIRED_FIELDS` (gate catches **iff** wired into the send path — its header says wiring still TODO) |
| `referral.tsx` | days after completed move | promotional | `referralCode='REFER15'`, `rewardPercent='15'` hardcoded defaults; static `/refer` link (non-unique). Concurrent "Phase 9 — signed per-customer referral codes" addresses this |

Shared kit `_ui.tsx`: mature. `Footer` gates unsubscribe to `kind='marketing'` + real-URL only; `SocialChips`/`postalAddress` never render placeholders; `money()` prevents phantom `$49`; CTA navy-on-orange ~5.8:1 (AA). `validation.ts` gate exists but only checks payload URL fields (`/url$/i`) + `REQUIRED_FIELDS` — it does **not** catch `href="#"` baked into JSX, and has no entry for `abandoned-checkout`/`pre-approval`/`job-completion`.

### Leadtracking (owned + hardened here)
| Stage/File | Trigger | Class | Recipient lookup | Send path |
|---|---|---|---|---|
| 1 `email1.html` (welcome + discount) | `POST /api/leads` (new lead) | promotional | `leads` by id | `sendWelcome`→`sendStage(1)` |
| 2 `email2.html` (brand story) | weekly cron, +7d | promotional | cron SELECT | `sendStage(2)` |
| 3 `email3.html` (urgency) | weekly cron, +7d | promotional | cron SELECT | `sendStage(3)` |
| 4 `email4.html` (re-engagement) | weekly cron, +7d | promotional | cron SELECT | `sendStage(4)` |

Provider message id: SendGrid `x-message-id` logged (not persisted per-lead). Open/click: self-hosted (`/api/track/open|click`). Unsubscribe: `/api/track/unsubscribe` (now signed-token + one-click POST). Bounce/complaint: **now** via `/api/webhooks/sendgrid`.

## Cross-system reality
- **Different providers** (Resend vs SendGrid), **different domains/creds**, **separate suppression stores.** A person can be a `Lead` (Leadtracking) *and* a `Customer` (WMIWCI-API); unsubscribing/bouncing in one does **not** propagate to the other. This is the central cross-system gap — see `suppression-rules.md` (shared-key strategy).
- Both send promotional mail; only Leadtracking's drip and WMIWCI-API's `abandoned-checkout/review-request/referral` are promotional (CAN-SPAM-scoped).
- Discount code sprawl: `MOVE10` (Leadtracking welcome) + `REFER15` (WMIWCI-API referral). Now centralized on the Leadtracking side (`lib/config.js`).
