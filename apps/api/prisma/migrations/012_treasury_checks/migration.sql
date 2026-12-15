-- Applied via `prisma db push` (same convention as 010, 011); this file
-- documents and marks it applied in the tracked migration history.
--
-- Adds fields the Treasury/Checks UI needs but the schema didn't have yet:
-- a display name and bank/cash/petty type on bank accounts, and a
-- transaction category. Both tables were empty (0 rows) at the time of
-- this change, so no backfill was needed.

ALTER TABLE "bank_accounts"
  ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'bank';

ALTER TABLE "bank_transactions"
  ADD COLUMN IF NOT EXISTS "category" TEXT;
