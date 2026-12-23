-- Evening report of the showroom (replaces the e-mail typed by hand) and the monthly objective. Additive only.
CREATE TABLE IF NOT EXISTS daily_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  showroom TEXT NOT NULL DEFAULT 'Rabat Agdal',
  user_id INTEGER,
  visitors INTEGER NOT NULL DEFAULT 0,
  sales_count INTEGER NOT NULL DEFAULT 0,
  sales_ttc REAL NOT NULL DEFAULT 0,
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'formulaire',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (day, showroom)
);

-- Opportunities noted in a report: each one is a CRM record with a dated follow-up note.
CREATE TABLE IF NOT EXISTS daily_report_opps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id INTEGER NOT NULL,
  contact_id INTEGER,
  note_id INTEGER,
  need TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS daily_report_opps_report ON daily_report_opps(report_id);

-- Monthly objective decided on 22/12/2026: 500,000 MAD TTC of CA commandé at least, 700,000 as ambition.
INSERT OR IGNORE INTO settings (key, value) VALUES ('objectif_mensuel_ttc', '500000'), ('objectif_ambition_ttc', '700000');
