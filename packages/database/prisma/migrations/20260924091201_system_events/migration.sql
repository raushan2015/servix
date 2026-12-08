-- AlterTable
ALTER TABLE "usage_record" ADD COLUMN     "latencyMs" INTEGER;

-- CreateTable
CREATE TABLE "system_event" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'info',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "system_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "system_event_organizationId_createdAt_idx" ON "system_event"("organizationId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "system_event" ADD CONSTRAINT "system_event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
