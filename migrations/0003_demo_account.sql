-- Pre-validated demo professional account, for GLAM to try the portal.
-- Suspend it from the back-office once it is no longer needed.
INSERT INTO companies (name, activity, city, tier)
SELECT 'Studio Démo (compte test)', 'Architecte d''intérieur', 'Rabat', 'premium'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'demo.pro@glamlighting.ma');

INSERT OR IGNORE INTO users (email, password_hash, password_salt, first_name, last_name, job_title, phone, company_id, role, status, validated_at)
VALUES ('demo.pro@glamlighting.ma', '665b32d82797cf1e3f1e08f7b731ba678ab69e7e37f73a45149acc721d167342', '58deba3018271f22a2ab335d5b37733e', 'Compte', 'Démo', 'Architecte d''intérieur', NULL,
  (SELECT MAX(id) FROM companies WHERE name = 'Studio Démo (compte test)'), 'pro', 'active', datetime('now'));
