-- Applied via `prisma db push` (same convention as 010-014); this file
-- documents and marks it applied in the tracked migration history.
--
-- "Key Ceremony": a tender's designated key-holders (specific people,
-- assigned manually — not automatically company_admin) must ALL submit
-- their key (re-entering their own login password) before the tender
-- can be awarded. A tender with no key-holders designated awards as
-- before, unrestricted — this is opt-in, not a default security gate.

CREATE TABLE "tender_key_holders" (
  "id" SERIAL PRIMARY KEY,
  "tenderId" TEXT NOT NULL,
  "userId" INTEGER NOT NULL,
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submittedAt" TIMESTAMP(3)
);

CREATE UNIQUE INDEX "tender_key_holders_tenderId_userId_key" ON "tender_key_holders"("tenderId", "userId");
CREATE INDEX "tender_key_holders_tenderId_idx" ON "tender_key_holders"("tenderId");

ALTER TABLE "tender_key_holders"
  ADD CONSTRAINT "tender_key_holders_tenderId_fkey" FOREIGN KEY ("tenderId") REFERENCES "tenders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tender_key_holders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Each key-holder sets their OWN key password (separate from their login
-- password, never visible to the admin who assigned them) to properly
-- match the existing (previously local-only) key-ceremony UI design.
ALTER TABLE "tender_key_holders"
  ADD COLUMN IF NOT EXISTS "keyPasswordHash" TEXT;
