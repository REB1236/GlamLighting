-- Historical data taken over from the former management software (ERP exports).
ALTER TABLE sales ADD COLUMN ext_id TEXT;
ALTER TABLE sales ADD COLUMN client_ext TEXT;
ALTER TABLE sales ADD COLUMN showroom TEXT;
ALTER TABLE sales ADD COLUMN seller TEXT;
ALTER TABLE sales ADD COLUMN erp_status TEXT;
ALTER TABLE sales ADD COLUMN invoice_no TEXT;
ALTER TABLE sales ADD COLUMN credit_ttc REAL;
CREATE UNIQUE INDEX IF NOT EXISTS sales_ext ON sales(ext_id);
CREATE INDEX IF NOT EXISTS sales_contact ON sales(contact_id);
CREATE INDEX IF NOT EXISTS sales_status ON sales(status);
ALTER TABLE sale_lines ADD COLUMN list_price REAL;
ALTER TABLE contacts ADD COLUMN ext_id TEXT;
ALTER TABLE contacts ADD COLUMN showroom TEXT;
ALTER TABLE contacts ADD COLUMN ice TEXT;
ALTER TABLE contacts ADD COLUMN mobile TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS contacts_ext ON contacts(ext_id);
CREATE INDEX IF NOT EXISTS contacts_phone ON contacts(phone);
CREATE INDEX IF NOT EXISTS contacts_updated ON contacts(updated_at);
CREATE TABLE IF NOT EXISTS price_list (
  ext_id TEXT PRIMARY KEY,
  ref TEXT,
  name TEXT,
  brand TEXT,
  sale_ht REAL,
  cost_ht REAL,
  sale_ttc REAL,
  cost_ttc REAL,
  network TEXT,
  discount REAL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS price_list_ref ON price_list(ref);
CREATE TABLE IF NOT EXISTS erp_imports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  file TEXT,
  rows INTEGER,
  created INTEGER,
  updated INTEGER,
  skipped INTEGER,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
