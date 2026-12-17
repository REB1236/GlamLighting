-- Inspiration & Journal: editorial magazine, back-office, audience and newsletter.

CREATE TABLE IF NOT EXISTS journal_categories (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kicker TEXT,
  description TEXT,
  cover TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  seo_title TEXT,
  seo_description TEXT
);

CREATE TABLE IF NOT EXISTS journal_authors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT,
  bio TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS journal_dossiers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  kicker TEXT,
  description TEXT,
  cover TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS journal_articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT,
  excerpt TEXT,
  category TEXT NOT NULL REFERENCES journal_categories(slug) ON UPDATE CASCADE,
  author_id INTEGER REFERENCES journal_authors(id) ON DELETE SET NULL,
  dossier_id INTEGER REFERENCES journal_dossiers(id) ON DELETE SET NULL,
  cover TEXT,
  cover_alt TEXT,
  cover_credit TEXT,
  body TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  publish_at TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  layout TEXT NOT NULL DEFAULT 'full',
  seo_title TEXT,
  seo_description TEXT,
  og_image TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_journal_articles_pub ON journal_articles (status, publish_at);
CREATE INDEX IF NOT EXISTS idx_journal_articles_cat ON journal_articles (category);

CREATE TABLE IF NOT EXISTS journal_article_products (
  article_id INTEGER NOT NULL REFERENCES journal_articles(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, product_id)
);

-- Uploaded photographs and videos (stored under journal/ in file storage).
CREATE TABLE IF NOT EXISTS journal_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  r2_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  mime TEXT,
  size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Daily audience counters per article. kind: view, product, share, inquiry.
CREATE TABLE IF NOT EXISTS journal_events (
  article_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  product_id INTEGER NOT NULL DEFAULT 0,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, day, kind, product_id)
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  source TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  unsubscribed_at TEXT
);
