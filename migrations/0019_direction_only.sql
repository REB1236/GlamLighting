-- Strategic and sensitive clients (State, embassies, royal institutions, personalities). Additive only.
-- strategic = 1: classified as such. direction_only = 1: set aside, invisible to the call lists until an administrator activates it.
ALTER TABLE contacts ADD COLUMN direction_only INTEGER NOT NULL DEFAULT 0;
ALTER TABLE contacts ADD COLUMN strategic INTEGER NOT NULL DEFAULT 0;
ALTER TABLE contacts ADD COLUMN strategic_brief TEXT;
