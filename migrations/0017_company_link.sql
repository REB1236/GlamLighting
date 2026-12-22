-- A person attached to the company they also buy through. Additive only: nothing existing changes.
ALTER TABLE contacts ADD COLUMN company_contact_id INTEGER;
CREATE INDEX IF NOT EXISTS contacts_company_contact ON contacts(company_contact_id);
