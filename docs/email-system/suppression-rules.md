# Suppression Rules

The send guard (`lib/suppression.js`) runs on the **latest** lead state immediately before every send. All signals **fail closed** (unknown ⇒ do not send).

## Signals (priority order) — `evaluate(lead, {kind})`
| Reason | Source | Blocks | Set by |
|---|---|---|---|
| `invalid_email` | `validate.isValidEmail` | all | intake / guard |
| `unsubscribed` | `leads.unsubscribed` | all promotional | footer link / one-click / webhook |
| `complaint` | `leads.complained` | all | SendGrid `spamreport` webhook |
| `hard_bounce` | `leads.bounced` | all | SendGrid `bounce`/`dropped` webhook |
| `suppressed` (do-not-contact) | `leads.suppressed` (+`suppression_reason`) | all | `suppress()` |
| `booked` | `leads.booked` | **promotional only** | admin/booking flip |

Transient SendGrid states (`deferred`, `blocked`, `processed`, `delivered`, `open`, `click`) never suppress.

## Where it runs (defense in depth)
1. **`campaign.sendStage`** calls `suppression.check()` before every send (welcome + drip).
2. **`cron/weekly-followup.js`** SQL also filters `suppressed/bounced/complained` (`dueLeads()`), so suppressed leads aren't even selected (pre-migration fallback: base filter + guard still blocks).
3. **`routes/webhooks.js`** feeds bounce/complaint/unsub back into the flags (idempotent).

## Idempotency (not a suppression signal, but co-located)
A partial unique index on `email_events (lead_id, email_number) WHERE event_type='sent'` makes stage sends single-shot. `sendStage` **claims** the row (`INSERT … ON CONFLICT DO NOTHING RETURNING id`) before sending; a lost claim ⇒ skip; a send failure ⇒ delete the claim so a retry can re-send.

## Cross-system parity (the open gap)
Leadtracking and WMIWCI-API keep **separate** suppression stores. To honor a suppression across both, key on the **email address**:
- **Recommended:** a shared `email_suppression(email_lower PK, reason, source, created_at)` table (or a small internal endpoint) both systems read before promotional sends and write on unsubscribe/bounce/complaint.
- **Interim (documented, not built here — needs the WMIWCI-API side + owner sign-off):** each system exposes a read-only "is this email suppressed?" check the other calls. Until then, an unsubscribe in one system does **not** stop the other — this is a named production blocker for full cross-system compliance.

## What a person can and cannot receive
- Unsubscribed/bounced/complained Leadtracking lead → **no** drip email, ever (guard + cron filter + webhook).
- Booked lead → no promotional drip (transactional WMIWCI-API mail still allowed by design).
- The same email unsubscribing in Leadtracking → **still** reachable by WMIWCI-API promotional mail until the shared-key store exists.
