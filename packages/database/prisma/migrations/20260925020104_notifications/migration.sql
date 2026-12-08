-- AlterTable
ALTER TABLE "notification" ADD COLUMN     "emailedAt" TIMESTAMP(3),
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'general',
ADD COLUMN     "organizationId" TEXT;

-- CreateIndex
CREATE INDEX "notification_userId_readAt_createdAt_idx" ON "notification"("userId", "readAt", "createdAt");
