-- A workspace is personal unless it is set up as a company.
CREATE TYPE "WorkspaceKind" AS ENUM ('personal', 'company');
ALTER TABLE "organization" ADD COLUMN "kind" "WorkspaceKind" NOT NULL DEFAULT 'personal';
-- Workspaces that already carry company details stay companies.
UPDATE "organization" SET "kind" = 'company' WHERE "industry" IS NOT NULL OR "size" IS NOT NULL OR "tagline" IS NOT NULL OR "website" IS NOT NULL;
