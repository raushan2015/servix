-- AlterTable
ALTER TABLE "task" ADD COLUMN     "limits" JSONB;

-- AlterTable
ALTER TABLE "agent_run" ADD COLUMN     "pausedBy" TEXT;

-- CreateTable
CREATE TABLE "connection_pause" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "connection_pause_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "connection_pause_organizationId_key_key" ON "connection_pause"("organizationId", "key");

-- AddForeignKey
ALTER TABLE "connection_pause" ADD CONSTRAINT "connection_pause_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
