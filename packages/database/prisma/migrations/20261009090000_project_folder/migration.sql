-- AlterTable
ALTER TABLE "project" ADD COLUMN "folderPath" TEXT;

-- A deleted (archived) project no longer holds its name: uniqueness is checked among the others in the commands.
DROP INDEX "project_organizationId_name_key";

-- CreateIndex
CREATE INDEX "project_organizationId_name_idx" ON "project"("organizationId", "name");
