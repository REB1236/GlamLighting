-- Revenue Recovery: follow-up sequence (J2, J7, J15, J30) on prospects. Additive only: no existing row is changed.
ALTER TABLE prospects ADD COLUMN seq_start TEXT;
ALTER TABLE prospects ADD COLUMN seq_step INTEGER NOT NULL DEFAULT 0;
