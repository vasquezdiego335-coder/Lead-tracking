-- ============================================================================
--  Migration: suppression + send idempotency  (2026-07-17)
--  ADDITIVE + IDEMPOTENT — safe to run on a live DB and to re-run. No column is
--  dropped or renamed; rollback is simply not reading the new columns.
--  Apply:  npm run db:migrate   (or paste into Railway's Query tab)
-- ============================================================================

-- 1) Suppression state on leads (bounce / complaint / do-not-contact) ---------
ALTER TABLE leads ADD COLUMN IF NOT EXISTS bounced            BOOLEAN     NOT NULL DEFAULT FALSE;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS complained         BOOLEAN     NOT NULL DEFAULT FALSE;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS suppressed         BOOLEAN     NOT NULL DEFAULT FALSE;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS suppression_reason TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS suppressed_at      TIMESTAMPTZ;

-- 2) Send idempotency: at most one 'sent' event per (lead, stage). The claim-
--    before-send in campaign.js relies on this partial unique index so a double
--    cron run or a retry can never send the same stage twice.
CREATE UNIQUE INDEX IF NOT EXISTS email_events_sent_uidx
    ON email_events (lead_id, email_number)
    WHERE event_type = 'sent';

-- 3) Keep the weekly-cron lookup fast now that it also filters suppression.
CREATE INDEX IF NOT EXISTS leads_sendable_idx
    ON leads (booked, unsubscribed, suppressed, bounced, complained, followup_stage, last_emailed_at);
