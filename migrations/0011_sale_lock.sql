-- A sale corrected by hand keeps its status and payment when an export of the former software is imported again.
ALTER TABLE sales ADD COLUMN status_locked INTEGER NOT NULL DEFAULT 0;
