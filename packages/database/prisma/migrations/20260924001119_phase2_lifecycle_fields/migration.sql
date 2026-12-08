-- DropIndex
DROP INDEX "task_organizationId_status_idx";

-- AlterTable
ALTER TABLE "agent" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "pausedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "meeting" ADD COLUMN     "createdByUserId" TEXT;

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "task" ADD COLUMN     "createdByUserId" TEXT;

-- CreateIndex
CREATE INDEX "agent_organizationId_status_idx" ON "agent"("organizationId", "status");

-- CreateIndex
CREATE INDEX "task_organizationId_status_position_idx" ON "task"("organizationId", "status", "position");

-- CreateIndex
CREATE INDEX "task_organizationId_projectId_idx" ON "task"("organizationId", "projectId");

-- CreateIndex
CREATE INDEX "task_organizationId_assigneeAgentId_idx" ON "task"("organizationId", "assigneeAgentId");
