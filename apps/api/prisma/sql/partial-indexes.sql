-- Enforce "one active account per username/email" while allowing duplicates
-- among soft-deleted rows. Run after `prisma db push` / migrations.
CREATE UNIQUE INDEX IF NOT EXISTS "users_username_active_key"
  ON "User" ("username")
  WHERE "deletedAt" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_active_key"
  ON "User" ("email")
  WHERE "deletedAt" IS NULL AND "email" IS NOT NULL;
