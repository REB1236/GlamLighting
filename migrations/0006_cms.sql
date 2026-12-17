-- Back-office: editable catalogue and site content (Vercel version).

-- One row per product changed in the back-office. data = the full product (JSON);
-- hidden = 1 removes it from the site. Products never edited come from src/data/catalog.json.
CREATE TABLE IF NOT EXISTS product_overrides (
  id INTEGER PRIMARY KEY,
  data TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Editable texts and photos of the pages, brands and home selection (JSON per key).
CREATE TABLE IF NOT EXISTS site_content (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO settings (key, value) VALUES ('catalog_version', '1');

-- New one-time code to create the first administrator on this database.
UPDATE settings SET value = 'ce1ccf31decbe1dfb955bb94a1662ad5d3680b69ab26a897305778bd1e584731'
  WHERE key = 'setup_code_sha256' AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin');
