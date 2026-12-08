-- AlterTable
ALTER TABLE "task" ADD COLUMN     "parentTaskId" TEXT,
ADD COLUMN     "createdByAgentId" TEXT,
ADD COLUMN     "reviewRounds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "idleRounds" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "task_dependency" (
    "taskId" TEXT NOT NULL,
    "dependsOnId" TEXT NOT NULL,

    CONSTRAINT "task_dependency_pkey" PRIMARY KEY ("taskId","dependsOnId")
);

-- CreateIndex
CREATE INDEX "task_dependency_dependsOnId_idx" ON "task_dependency"("dependsOnId");

-- CreateIndex
CREATE INDEX "task_parentTaskId_idx" ON "task"("parentTaskId");

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_parentTaskId_fkey" FOREIGN KEY ("parentTaskId") REFERENCES "task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_dependsOnId_fkey" FOREIGN KEY ("dependsOnId") REFERENCES "task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
