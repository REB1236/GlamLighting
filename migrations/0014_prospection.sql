-- Sales prospecting: one row per contact being prospected (queue state), plus a log of every call.
-- Additive only: existing contacts and notes are untouched.
CREATE TABLE IF NOT EXISTS prospects (
  contact_id INTEGER PRIMARY KEY,
  owner_id INTEGER,
  stage TEXT NOT NULL DEFAULT 'a_appeler',
  priority INTEGER NOT NULL DEFAULT 2,
  next_call_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_call_at TEXT,
  last_outcome TEXT,
  channel TEXT,
  why TEXT,
  website TEXT,
  address TEXT,
  source_label TEXT,
  source_url TEXT,
  do_not_contact INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS prospects_queue ON prospects(owner_id, stage, next_call_at);

CREATE TABLE IF NOT EXISTS prospect_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL,
  user_id INTEGER,
  outcome TEXT NOT NULL,
  note TEXT,
  followup TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS prospect_calls_contact ON prospect_calls(contact_id);
CREATE INDEX IF NOT EXISTS prospect_calls_user ON prospect_calls(user_id, created_at);
