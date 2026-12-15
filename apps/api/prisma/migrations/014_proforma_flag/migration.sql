-- Applied via `prisma db push` (same convention as 010/011/012); this file
-- documents and marks it applied in the tracked migration history.
--
-- Adds a flag distinguishing proforma (pre-sale estimate, no tax-office
-- registration) from final invoices. The feature-parity audit found this
-- entirely missing from the new platform. Reuses the existing Invoice
-- model/table rather than a separate one, since a proforma is the same
-- document shape with different legal status.
--
-- (ExchangeRate model/table already existed in schema+DB with no API
-- wired to it - no migration needed there, just the backend endpoints.)

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "isProforma" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "budget_lines"
  ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'expense';
