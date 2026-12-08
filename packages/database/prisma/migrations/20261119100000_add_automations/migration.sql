-- CreateTable
CREATE TABLE "automation_draft" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT 'custom',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "language" TEXT NOT NULL DEFAULT 'bash',
    "source" TEXT NOT NULL,
    "trigger" JSONB NOT NULL,
    "policy" JSONB NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_draft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_secret" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "scope" TEXT NOT NULL DEFAULT 'global',
    "automationId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_secret_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_notification_rule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "onFailure" BOOLEAN NOT NULL DEFAULT true,
    "onTimeout" BOOLEAN NOT NULL DEFAULT true,
    "onSuccess" BOOLEAN NOT NULL DEFAULT false,
    "onRecovery" BOOLEAN NOT NULL DEFAULT true,
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 1,
    "cooldownMin" INTEGER NOT NULL DEFAULT 15,
    "quietHoursStart" TEXT,
    "quietHoursEnd" TEXT,
    "channels" TEXT[] DEFAULT ARRAY['in_app']::TEXT[],
    "failureStreak" INTEGER NOT NULL DEFAULT 0,
    "lastNotifiedAt" TIMESTAMP(3),
    "lastStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_notification_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_event_cursor" (
    "id" TEXT NOT NULL,
    "lastSeq" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_event_cursor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "automation_draft_organizationId_updatedAt_idx" ON "automation_draft"("organizationId", "updatedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "automation_draft_organizationId_automationId_key" ON "automation_draft"("organizationId", "automationId");

-- CreateIndex
CREATE INDEX "automation_secret_organizationId_automationId_idx" ON "automation_secret"("organizationId", "automationId");

-- CreateIndex
CREATE UNIQUE INDEX "automation_secret_organizationId_name_key" ON "automation_secret"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "automation_notification_rule_organizationId_automationId_key" ON "automation_notification_rule"("organizationId", "automationId");

-- AddForeignKey
ALTER TABLE "automation_draft" ADD CONSTRAINT "automation_draft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_secret" ADD CONSTRAINT "automation_secret_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_notification_rule" ADD CONSTRAINT "automation_notification_rule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
