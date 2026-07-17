# Lifecycle Journeys

## Leadtracking drip (promotional) — hardened
| Step | Timing | Template | Stop conditions |
|---|---|---|---|
| 1 Welcome + discount | immediate on `POST /api/leads` (new lead) | `email1` | discount invalid ⇒ skipped; any suppression signal; already sent (idempotent) |
| 2 Brand story | +7d (`FOLLOWUP_GAP_DAYS`) | `email2` | booked / unsubscribed / bounced / complained / suppressed |
| 3 Urgency | +7d | `email3` | same |
| 4 Re-engagement | +7d | `email4` | same |

Global stops (enforced in `dueLeads()` SQL **and** `sendStage` guard): `booked`, `unsubscribed`, `bounced`, `complained`, `suppressed`. Stage never exceeds 4. `followup_stage` advances monotonically (`GREATEST`), so a re-run can't regress or double-send.

**Honest constraints:** the welcome email *is* the discount email — if the offer isn't valid (disabled/expired/not-started), the send is **cancelled**, not shipped with an expired code. Urgency copy in `email3` must not assert availability it can't verify (owner content review recommended; the code no longer fabricates a discount).

## WMIWCI-API transactional/promotional (other agent's scope — reference)
Booking lifecycle (pre-approval → confirmation → receipt → reminder → completion → cancellation/updated/declined) is transactional (CAN-SPAM-exempt, no unsubscribe row). `abandoned-checkout` / `review-request` / `referral` are promotional (marketing footer). Suppression rules there (incomplete job, open complaint, refund, dispute, existing review, referral eligibility) are being implemented by the concurrent worker; this doc does not duplicate them.

## Cross-system ordering hazards
- A person who is both a Lead and a booked Customer: Leadtracking stops the drip on `booked=TRUE` (must be flipped when they book). If the booking happens only in WMIWCI-API's DB, Leadtracking won't know unless `booked` is set here too — wire the booking event to flip the Leadtracking lead (owner/integration item).
- Unsubscribe/bounce parity across systems: see `suppression-rules.md` (shared-key store, not yet built).
