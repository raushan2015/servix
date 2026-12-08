-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('not_installed', 'installing', 'needs_login', 'connected', 'error');

-- CreateTable
CREATE TABLE "ai_subscription" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "cliKey" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'not_installed',
    "account" TEXT,
    "cliVersion" TEXT,
    "runtime" TEXT NOT NULL DEFAULT 'container',
    "lastCheckedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_subscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_subscription_organizationId_providerKey_idx" ON "ai_subscription"("organizationId", "providerKey");

-- CreateIndex
CREATE UNIQUE INDEX "ai_subscription_organizationId_userId_cliKey_key" ON "ai_subscription"("organizationId", "userId", "cliKey");

-- AddForeignKey
ALTER TABLE "ai_subscription" ADD CONSTRAINT "ai_subscription_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_subscription" ADD CONSTRAINT "ai_subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
