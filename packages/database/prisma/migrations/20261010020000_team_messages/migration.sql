-- AlterTable
ALTER TABLE "task" ADD COLUMN "failedAttempts" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "agent_run" ADD COLUMN "outcome" TEXT,
ADD COLUMN "outcomeNote" TEXT;

-- CreateTable
CREATE TABLE "team_message" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "runId" TEXT,
    "kind" TEXT NOT NULL,
    "fromAgentId" TEXT,
    "body" TEXT NOT NULL,
    "options" TEXT[],
    "replyToId" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "team_message_goalId_kind_readAt_idx" ON "team_message"("goalId", "kind", "readAt");

-- CreateIndex
CREATE INDEX "team_message_taskId_kind_readAt_idx" ON "team_message"("taskId", "kind", "readAt");

-- AddForeignKey
ALTER TABLE "team_message" ADD CONSTRAINT "team_message_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
