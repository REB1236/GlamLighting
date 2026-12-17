-- Requests sent from the public site (appointment, quote or product information). Additive only.
CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'nouvelle',
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  city TEXT,
  profile TEXT,
  product_id INTEGER,
  product_label TEXT,
  variant TEXT,
  preferred_date TEXT,
  preferred_slot TEXT,
  message TEXT,
  consent_at TEXT NOT NULL,
  source_url TEXT,
  contact_id INTEGER,
  ack_sent INTEGER NOT NULL DEFAULT 0,
  notify_sent INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT,
  handled_by INTEGER,
  handled_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS inquiries_created ON inquiries(created_at);
CREATE INDEX IF NOT EXISTS inquiries_ip ON inquiries(ip_hash, created_at);
