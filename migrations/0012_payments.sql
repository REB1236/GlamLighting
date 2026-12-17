-- Real payments from the former software, and sales left out of the follow-up of what is still due.
ALTER TABLE sales ADD COLUMN pay_synced INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sales ADD COLUMN collect_excluded INTEGER NOT NULL DEFAULT 0;
