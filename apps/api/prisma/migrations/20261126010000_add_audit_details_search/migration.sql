-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN "detailsSearch" TEXT;

-- CreateIndex
CREATE INDEX "AuditLog_subject_idx" ON "AuditLog"("subject");

-- Detail search uses substring matching over a small, denormalized text
-- column. pg_trgm lets Postgres use a GIN index for the leading-wildcard LIKE.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex
CREATE INDEX "AuditLog_detailsSearch_trgm_idx"
  ON "AuditLog" USING gin ("detailsSearch" gin_trgm_ops);
