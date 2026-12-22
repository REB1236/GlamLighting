-- Duplicate contacts: reversible merge. Additive only: no row is deleted, duplicates keep their record with merged_into set.
ALTER TABLE contacts ADD COLUMN merged_into INTEGER;
CREATE INDEX IF NOT EXISTS contacts_merged ON contacts(merged_into);

-- One row per merge: what moved, and the master's fields before they were completed, to undo it exactly.
CREATE TABLE IF NOT EXISTS contact_merges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  master_id INTEGER NOT NULL,
  dup_ids TEXT NOT NULL,
  rule TEXT NOT NULL,
  master_before TEXT NOT NULL,
  moved TEXT NOT NULL,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  undone_at TEXT,
  undone_by INTEGER
);
CREATE INDEX IF NOT EXISTS contact_merges_master ON contact_merges(master_id);

-- People a person said are different: never merged automatically.
CREATE TABLE IF NOT EXISTS contact_not_dup (
  a INTEGER NOT NULL,
  b INTEGER NOT NULL,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (a, b)
);

-- Possible-duplicate groups set aside ("ce ne sont pas les mêmes").
CREATE TABLE IF NOT EXISTS contact_dup_dismissed (
  key TEXT PRIMARY KEY,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
