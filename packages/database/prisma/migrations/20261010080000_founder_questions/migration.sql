-- CreateTable
CREATE TABLE "founder_question" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "projectId" TEXT,
    "askedByAgentId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'decision',
    "title" TEXT NOT NULL,
    "feature" TEXT,
    "context" TEXT NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "recommended" TEXT,
    "reason" TEXT,
    "risks" TEXT,
    "priority" "TaskPriority" NOT NULL DEFAULT 'medium',
    "taskIds" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'pending',
    "answerKind" TEXT,
    "answerOption" TEXT,
    "answerNote" TEXT,
    "answeredById" TEXT,
    "answeredAt" TIMESTAMP(3),
    "thread" JSONB NOT NULL DEFAULT '[]',
    "founderActedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "founder_question_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "founder_question_organizationId_status_idx" ON "founder_question"("organizationId", "status");

-- CreateIndex
CREATE INDEX "founder_question_goalId_idx" ON "founder_question"("goalId");

-- AddForeignKey
ALTER TABLE "founder_question" ADD CONSTRAINT "founder_question_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
