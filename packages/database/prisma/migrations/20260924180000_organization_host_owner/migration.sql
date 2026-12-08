-- AlterTable
ALTER TABLE "organization" ADD COLUMN     "hostOwner" BOOLEAN NOT NULL DEFAULT false;

-- Existing installs: the demo company created by the seed owns the host.
UPDATE "organization" SET "hostOwner" = true WHERE "slug" = 'techshan';
