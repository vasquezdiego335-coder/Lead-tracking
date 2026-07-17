# Deliverability

Status legend: ✅ done in code · ⚠️ needs config · ❓ **UNVERIFIED** (needs live DNS/provider access I don't have).

## Authentication (sending domain `moveitclearit.com` via SendGrid)
| Item | Status | Note |
|---|---|---|
| SPF | ❓ UNVERIFIED | Confirm SendGrid include is in the domain's SPF record. |
| DKIM | ❓ UNVERIFIED | SendGrid domain authentication (CNAMEs) must be validated. |
| DMARC | ❓ UNVERIFIED | Publish `p=quarantine`/`reject` with alignment; confirm From-domain aligns. |
| From alignment | ⚠️ | `MAIL_FROM`/`config.FROM` must be on the authenticated domain (`hello@moveitclearit.com`). |
| Reply-To | ✅ | `config.REPLY_TO` (defaults to support email). |

Prior audit note: `wemoveitweclearit.com` has **no MX** (inbound bounces); outbound on `moveitclearit.com` was DKIM-OK. Verify current DNS before sending.

## Unsubscribe / one-click
| Item | Status |
|---|---|
| Visible footer unsubscribe (signed token) | ✅ all 4 templates |
| `List-Unsubscribe` header | ✅ set when `listUnsubscribeUrl` supplied (`campaign.js` always supplies it) |
| `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058) | ✅ header + `POST /api/track/unsubscribe` |
| Token security | ✅ HMAC-SHA256, constant-time verify, no guessable id |

## Provider event webhook
- `POST /api/webhooks/sendgrid` ingests delivery events → suppression.
- Signature: ✅ ECDSA verification implemented; ⚠️ requires `SENDGRID_WEBHOOK_PUBLIC_KEY` (Signed Event Webhook). Without it, events are processed but logged **UNVERIFIED** — set the key before production.
- Events consumed: `bounce`, `dropped`, `spamreport`, `unsubscribe`, `group_unsubscribe`. Dedup: idempotent flag flips.
- ❓ UNVERIFIED end-to-end: the webhook URL must be registered in SendGrid and reachable at `PUBLIC_BASE_URL`.

## CAN-SPAM (promotional)
| Requirement | Status |
|---|---|
| Accurate sender identification | ✅ (brand name, no retired slogan) |
| Physical postal address | ⚠️ **BLOCKER** — `COMPANY_POSTAL_ADDRESS` unset; slot wired, renders when provided. Not compliant until set. |
| Clear unsubscribe + honored promptly | ✅ (immediate flag flip) |
| No deceptive subject/urgency | ✅ (Leadtracking); WMIWCI-API urgency claims are the other agent's scope |

## Tracking
Self-hosted open/click (`/api/track/*`); SendGrid's own open/click tracking is disabled to avoid double-wrapping. UTM: Leadtracking links carry the tracked-redirect; a shared UTM convention (`utm_source=lifecycle&utm_medium=email&utm_campaign=<journey>&utm_content=<template>`) is recommended for cross-system parity but not retrofitted into the WMIWCI-API side here.
