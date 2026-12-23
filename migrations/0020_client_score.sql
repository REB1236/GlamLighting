-- Clients of the house (own companies, family): kept out of the score and of the call lists. Additive only.
-- The score itself is never stored: it is worked out from the sales each time, so it is always up to date.
ALTER TABLE contacts ADD COLUMN internal INTEGER NOT NULL DEFAULT 0;
