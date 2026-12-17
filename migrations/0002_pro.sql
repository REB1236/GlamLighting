-- GLAM professional portal. Additive only.

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- One-time code that lets the first GLAM administrator create an account.
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('setup_code_sha256', '11083a87e7468da7d246a1ee2fb24efc3c81c2a9d7960c06f918eeac35df9056');

CREATE TABLE IF NOT EXISTS advisors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  title TEXT,
  email TEXT,
  phone TEXT,
  whatsapp TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  activity TEXT NOT NULL,
  ice TEXT,
  address TEXT,
  city TEXT,
  country TEXT NOT NULL DEFAULT 'Maroc',
  website TEXT,
  description TEXT,
  tier TEXT NOT NULL DEFAULT 'partner',
  advisor_id INTEGER,
  discount_pct REAL,
  payment_terms TEXT,
  terms_note TEXT,
  admin_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  job_title TEXT,
  phone TEXT,
  company_id INTEGER,
  role TEXT NOT NULL DEFAULT 'pro',
  status TEXT NOT NULL DEFAULT 'pending',
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  validated_at TEXT,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  client TEXT,
  location TEXT,
  kind TEXT,
  budget TEXT,
  target_date TEXT,
  status TEXT NOT NULL DEFAULT 'en_cours',
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  viewed_at TEXT
);
CREATE INDEX IF NOT EXISTS projects_company ON projects(company_id);

CREATE TABLE IF NOT EXISTS project_spaces (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS project_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  space_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  variant TEXT,
  qty INTEGER NOT NULL DEFAULT 1,
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS items_project ON project_items(project_id);

CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_company_id INTEGER,
  project_id INTEGER,
  quote_id INTEGER,
  kind TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT,
  size INTEGER,
  uploaded_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  company_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  project_id INTEGER,
  kind TEXT NOT NULL DEFAULT 'devis',
  status TEXT NOT NULL DEFAULT 'envoyee',
  message TEXT,
  admin_message TEXT,
  valid_until TEXT,
  delivery_estimate TEXT,
  total_ht REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quote_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quote_id INTEGER NOT NULL,
  product_id INTEGER,
  ref TEXT,
  label TEXT NOT NULL,
  space TEXT,
  variant TEXT,
  qty INTEGER NOT NULL DEFAULT 1,
  unit_price REAL,
  discount_pct REAL,
  comment TEXT,
  availability TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  company_id INTEGER NOT NULL,
  quote_id INTEGER,
  status TEXT NOT NULL DEFAULT 'confirmee',
  total_ht REAL,
  eta TEXT,
  delivery_address TEXT,
  carrier TEXT,
  tracking TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS service_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  project_id INTEGER,
  product_id INTEGER,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  preferred_date TEXT,
  status TEXT NOT NULL DEFAULT 'nouvelle',
  admin_reply TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER,
  user_id INTEGER,
  for_admin INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pro_prices (
  product_id INTEGER PRIMARY KEY,
  price_ht REAL,
  availability TEXT,
  lead_time TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tiers (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  discount_pct REAL,
  payment_terms TEXT,
  perks TEXT
);
INSERT OR IGNORE INTO tiers (slug, name, position) VALUES
  ('partner', 'Glam Partner', 1),
  ('premium', 'Glam Premium', 2),
  ('signature', 'Glam Signature', 3);

CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT,
  min_tier TEXT NOT NULL DEFAULT 'partner',
  ends_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER,
  brand TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  r2_key TEXT,
  url TEXT,
  filename TEXT,
  size INTEGER,
  min_tier TEXT NOT NULL DEFAULT 'partner',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
