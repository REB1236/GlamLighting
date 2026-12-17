-- GLAM management: team roles, CRM, stock, purchases, sales, expenses, marketing. Additive only.

CREATE TABLE IF NOT EXISTS staff_invites (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  role TEXT NOT NULL,
  created_by INTEGER,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  area TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS audit_created ON audit_log(created_at);

CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'particulier',
  first_name TEXT,
  last_name TEXT,
  company TEXT,
  email TEXT,
  phone TEXT,
  city TEXT,
  source TEXT,
  campaign_id INTEGER,
  status TEXT NOT NULL DEFAULT 'prospect',
  owner_id INTEGER,
  company_id INTEGER,
  tags TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS contacts_status ON contacts(status);

CREATE TABLE IF NOT EXISTS contact_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL,
  user_id INTEGER,
  kind TEXT NOT NULL DEFAULT 'note',
  body TEXT NOT NULL,
  due_at TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS contact_notes_contact ON contact_notes(contact_id);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  brands TEXT,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  country TEXT,
  currency TEXT NOT NULL DEFAULT 'MAD',
  payment_terms TEXT,
  lead_time TEXT,
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER UNIQUE,
  ref TEXT,
  label TEXT NOT NULL,
  brand TEXT,
  location TEXT,
  qty INTEGER NOT NULL DEFAULT 0,
  min_qty INTEGER,
  unit_cost REAL,
  sale_price REAL,
  supplier_id INTEGER,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS stock_items_ref ON stock_items(ref);

CREATE TABLE IF NOT EXISTS stock_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  qty_after INTEGER,
  kind TEXT NOT NULL,
  unit_cost REAL,
  ref_type TEXT,
  ref_id INTEGER,
  note TEXT,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS stock_moves_item ON stock_moves(item_id);

CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  supplier_id INTEGER,
  status TEXT NOT NULL DEFAULT 'brouillon',
  ordered_at TEXT,
  expected_at TEXT,
  received_at TEXT,
  extra_costs REAL,
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purchase_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_id INTEGER NOT NULL,
  item_id INTEGER,
  product_id INTEGER,
  ref TEXT,
  label TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  qty_received INTEGER NOT NULL DEFAULT 0,
  unit_cost REAL
);
CREATE INDEX IF NOT EXISTS purchase_lines_purchase ON purchase_lines(purchase_id);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  sold_at TEXT NOT NULL,
  contact_id INTEGER,
  customer_name TEXT,
  channel TEXT NOT NULL DEFAULT 'showroom',
  payment TEXT,
  status TEXT NOT NULL DEFAULT 'payee',
  delivery TEXT NOT NULL DEFAULT 'emportee',
  delivery_date TEXT,
  delivery_address TEXT,
  discount REAL,
  total_ttc REAL NOT NULL DEFAULT 0,
  paid REAL,
  notes TEXT,
  user_id INTEGER,
  source TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS sales_date ON sales(sold_at);

CREATE TABLE IF NOT EXISTS sale_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL,
  item_id INTEGER,
  product_id INTEGER,
  ref TEXT,
  label TEXT NOT NULL,
  brand TEXT,
  qty INTEGER NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0,
  unit_cost REAL
);
CREATE INDEX IF NOT EXISTS sale_lines_sale ON sale_lines(sale_id);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  spent_at TEXT NOT NULL,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  amount REAL NOT NULL,
  supplier_id INTEGER,
  notes TEXT,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS expenses_date ON expenses(spent_at);

CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  channel TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'prevue',
  starts_at TEXT,
  ends_at TEXT,
  budget REAL,
  spent REAL,
  goal TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
