-- This migration was applied via `prisma db push` (same convention as 010);
-- this file documents and marks it applied in the tracked migration history.
--
-- Adds book-type support to journal entries, enabling the Dual-Book System
-- (legal book vs internal book) to filter/create entries per book instead
-- of mixing both into a single undifferentiated list.

CREATE TYPE "BookType" AS ENUM ('LEGAL', 'INTERNAL');

ALTER TABLE "journal_entries"
  ADD COLUMN IF NOT EXISTS "book" "BookType" NOT NULL DEFAULT 'LEGAL';
