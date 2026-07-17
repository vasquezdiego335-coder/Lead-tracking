-- ============================================================================
--  Moving-company lead tracking + email automation — PostgreSQL schema
--  Target: Railway PostgreSQL
--  Run once:  npm run db:init      (or paste into Railway's Query tab)
-- ============================================================================

-- ---------------------------------------------------------------------------
--  leads : one row per person who submitted the popup
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leads (
    id               BIGSERIAL      PRIMARY KEY,
    email            TEXT           NOT NULL,

    -- marketing attribution (all optional, captured by the popup)
    utm_source       TEXT,
    utm_medium       TEXT,
    utm_campaign     TEXT,
    utm_content      TEXT,
    referrer         TEXT,
    landing_page     TEXT,
    device           TEXT,                                   -- mobile | tablet | desktop

    -- the moment the lead was captured (client sends ISO; DB default is a safety net)
    "timestamp"      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    -- business state
    discount_claimed BOOLEAN        NOT NULL DEFAULT TRUE,   -- popup submit == discount activated
    booked           BOOLEAN        NOT NULL DEFAULT FALSE,  -- flip TRUE when they book (stops emails)

    -- email drip + housekeeping (added for the cron/email system)
    followup_stage   INTEGER        NOT NULL DEFAULT 0,      -- 0..4, which email they last received
    last_emailed_at  TIMESTAMPTZ,
    unsubscribed     BOOLEAN        NOT NULL DEFAULT FALSE,
    booked_at        TIMESTAMPTZ,

    -- suppression (bounce / complaint / do-not-contact) — see migrations/
    bounced            BOOLEAN      NOT NULL DEFAULT FALSE,
    complained         BOOLEAN      NOT NULL DEFAULT FALSE,
    suppressed         BOOLEAN      NOT NULL DEFAULT FALSE,
    suppression_reason TEXT,
    suppressed_at      TIMESTAMPTZ,

    created_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

-- De-dupe by email (case-insensitive) so we never email the same person twice.
-- The API upserts against this index.
CREATE UNIQUE INDEX IF NOT EXISTS leads_email_lower_uidx ON leads (lower(email));

-- Fast lookups for the weekly cron.
CREATE INDEX IF NOT EXISTS leads_followup_idx ON leads (booked, unsubscribed, followup_stage, last_emailed_at);

-- ---------------------------------------------------------------------------
--  email_events : append-only log of everything we send + opens/clicks
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS email_events (
    id            BIGSERIAL     PRIMARY KEY,
    lead_id       BIGINT        REFERENCES leads(id) ON DELETE CASCADE,
    email_number  INTEGER,                                  -- 1..4 (which template)
    event_type    TEXT          NOT NULL,                   -- sent | open | click | error
    url           TEXT,                                     -- clicked URL, or error text
    user_agent    TEXT,
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS email_events_lead_idx  ON email_events (lead_id);
CREATE INDEX IF NOT EXISTS email_events_type_idx  ON email_events (event_type);

-- Send idempotency: at most one 'sent' event per (lead, stage). campaign.js
-- claims this row BEFORE sending, so a double cron run can't double-send.
CREATE UNIQUE INDEX IF NOT EXISTS email_events_sent_uidx
    ON email_events (lead_id, email_number) WHERE event_type = 'sent';

-- ---------------------------------------------------------------------------
--  keep updated_at fresh on any UPDATE
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS leads_set_updated_at ON leads;
CREATE TRIGGER leads_set_updated_at
    BEFORE UPDATE ON leads
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
--  Handy reporting views (optional)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW lead_funnel AS
SELECT
    COUNT(*)                                        AS total_leads,
    COUNT(*) FILTER (WHERE booked)                  AS booked_leads,
    COUNT(*) FILTER (WHERE NOT booked)              AS open_leads,
    COUNT(*) FILTER (WHERE unsubscribed)            AS unsubscribed_leads,
    ROUND(100.0 * COUNT(*) FILTER (WHERE booked) / NULLIF(COUNT(*), 0), 1) AS booked_pct
FROM leads;
