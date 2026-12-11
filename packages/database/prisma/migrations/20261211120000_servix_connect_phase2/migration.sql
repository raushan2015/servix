-- Servix Connect Phase 2: destination delegated principal binding, permission upgrade workflow, and operation ledger.

ALTER TABLE "connect_peer"
  ADD COLUMN "delegatedUserId" TEXT;

ALTER TABLE "connect_peer"
  ADD CONSTRAINT "connect_peer_delegatedUserId_fkey" FOREIGN KEY ("delegatedUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "connect_permission_request" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "peerId" TEXT NOT NULL,
  "direction" TEXT NOT NULL,
  "remoteRequestId" TEXT,
  "requestedAccessLevel" TEXT NOT NULL DEFAULT 'custom',
  "requestedScopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "approvedAccessLevel" TEXT,
  "grantedScopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "reason" TEXT,
  "decisionNote" TEXT,
  "requestedByUserId" TEXT,
  "requestedByEmail" TEXT,
  "requestedByName" TEXT,
  "reviewedByUserId" TEXT,
  "delegatedUserId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending_approval',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "connect_permission_request_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "connect_permission_request_organizationId_direction_status_idx" ON "connect_permission_request"("organizationId", "direction", "status");
CREATE INDEX "connect_permission_request_peerId_status_idx" ON "connect_permission_request"("peerId", "status");

ALTER TABLE "connect_permission_request"
  ADD CONSTRAINT "connect_permission_request_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "connect_permission_request"
  ADD CONSTRAINT "connect_permission_request_peerId_fkey" FOREIGN KEY ("peerId") REFERENCES "connect_peer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "connect_operation" (
  "id" TEXT NOT NULL,
  "operationUuid" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "peerId" TEXT,
  "peerInstallationId" TEXT NOT NULL,
  "operationName" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "targetResource" TEXT,
  "originUserId" TEXT,
  "originUserEmail" TEXT,
  "originUserName" TEXT,
  "delegatedUserId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'accepted',
  "idempotent" BOOLEAN NOT NULL DEFAULT false,
  "destructive" BOOLEAN NOT NULL DEFAULT false,
  "expectedDisconnect" BOOLEAN NOT NULL DEFAULT false,
  "responseStatus" INTEGER,
  "responseBody" JSONB,
  "errorCode" TEXT,
  "errorMessage" TEXT,
  "correlationId" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "connect_operation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "connect_operation_organizationId_role_operationUuid_key" ON "connect_operation"("organizationId", "role", "operationUuid");
CREATE INDEX "connect_operation_organizationId_peerId_createdAt_idx" ON "connect_operation"("organizationId", "peerId", "createdAt" DESC);

ALTER TABLE "connect_operation"
  ADD CONSTRAINT "connect_operation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
