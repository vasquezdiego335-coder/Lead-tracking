# Rollback

Rollback is **non-destructive** by design — no column is dropped, no data is destroyed.

## Code
- All work is on branch `claude/email-production-readiness` (Leadtracking). To revert, deploy the previous branch/commit. Nothing was force-pushed; the prior WIP branch `feat/weekly-discord-report` is intact.
- No commits were made without request — the branch carries the changes in the working tree until you choose to commit.

## Database
- The migration is **additive + idempotent** (`ALTER TABLE … ADD COLUMN IF NOT EXISTS`, `CREATE … IF NOT EXISTS`). Rolling back the code simply stops reading the new columns; they can stay in place harmlessly.
- If you must remove them (not required): `ALTER TABLE leads DROP COLUMN IF EXISTS suppressed, …;` `DROP INDEX IF EXISTS email_events_sent_uidx;`. Only do this if no newer code depends on them.
- **The idempotency index is safe to keep even on rollback** — old code inserts `sent` rows and the unique index only prevents duplicates.

## Provider
- The SendGrid webhook can be disabled in the SendGrid dashboard without code changes; suppression flags already set remain honored by the guard.
- `UNSUB_ALLOW_LEGACY=true` re-enables old `?lid=` unsubscribe links if any pre-existing emails used them (default off).

## What rollback does NOT depend on
- No destructive migration, no table rewrite, no data deletion. Feature toggles (`DISCOUNT_ACTIVE`, cron service on/off) give a fast partial rollback without redeploying.
