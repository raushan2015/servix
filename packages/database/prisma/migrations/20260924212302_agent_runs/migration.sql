-- CreateEnum
CREATE TYPE "AgentRunStatus" AS ENUM ('queued', 'preparing', 'running', 'succeeded', 'failed', 'cancelled');

-- AlterTable
ALTER TABLE "agent" ADD COLUMN     "connection" JSONB,
ADD COLUMN     "roleKey" TEXT;

-- AlterTable
ALTER TABLE "task_comment" ADD COLUMN     "authorAgentId" TEXT;

-- AlterTable
ALTER TABLE "usage_record" ADD COLUMN     "modelName" TEXT,
ADD COLUMN     "runId" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'api';

-- CreateTable
CREATE TABLE "agent_run" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "taskId" TEXT,
    "projectId" TEXT,
    "requestedById" TEXT,
    "status" "AgentRunStatus" NOT NULL DEFAULT 'queued',
    "connection" TEXT NOT NULL,
    "connectionUserId" TEXT,
    "target" TEXT NOT NULL DEFAULT 'container',
    "prompt" TEXT NOT NULL,
    "model" TEXT,
    "summary" TEXT,
    "error" TEXT,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "hostRunId" TEXT,
    "lineCursor" INTEGER NOT NULL DEFAULT 0,
    "eventCount" INTEGER NOT NULL DEFAULT 0,
    "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "agent_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_run_event" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_run_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_run_organizationId_agentId_queuedAt_idx" ON "agent_run"("organizationId", "agentId", "queuedAt");

-- CreateIndex
CREATE INDEX "agent_run_organizationId_taskId_idx" ON "agent_run"("organizationId", "taskId");

-- CreateIndex
CREATE INDEX "agent_run_organizationId_status_idx" ON "agent_run"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "agent_run_event_runId_seq_key" ON "agent_run_event"("runId", "seq");

-- AddForeignKey
ALTER TABLE "task_comment" ADD CONSTRAINT "task_comment_authorAgentId_fkey" FOREIGN KEY ("authorAgentId") REFERENCES "agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_run_event" ADD CONSTRAINT "agent_run_event_runId_fkey" FOREIGN KEY ("runId") REFERENCES "agent_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;
