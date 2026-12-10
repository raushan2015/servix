-- CreateTable
CREATE TABLE "connect_identity" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "roleLabel" TEXT,
    "customRoleLabel" TEXT,
    "publicKey" TEXT NOT NULL,
    "privateKeySealed" TEXT NOT NULL,
    "kxPublicKey" TEXT NOT NULL,
    "kxPrivateKeySealed" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "hostBindingHash" TEXT,
    "cloneDetected" BOOLEAN NOT NULL DEFAULT false,
    "discoveryEnabled" BOOLEAN NOT NULL DEFAULT true,
    "heartbeatIntervalSec" INTEGER NOT NULL DEFAULT 30,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rotatedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "connect_identity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connect_peer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "peerInstallationId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "roleLabel" TEXT,
    "customRoleLabel" TEXT,
    "publicKey" TEXT NOT NULL,
    "kxPublicKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "primaryAddress" TEXT NOT NULL,
    "knownAddresses" JSONB NOT NULL DEFAULT '[]',
    "appVersion" TEXT NOT NULL,
    "protocolVersion" TEXT NOT NULL,
    "capabilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "trustStatus" TEXT NOT NULL DEFAULT 'trusted',
    "availabilityStatus" TEXT NOT NULL DEFAULT 'offline',
    "inboundPermissions" TEXT[] DEFAULT ARRAY['monitoring:read']::TEXT[],
    "outboundPermissions" TEXT[] DEFAULT ARRAY['monitoring:read']::TEXT[],
    "peerSecretSealed" TEXT NOT NULL,
    "credentialVersion" INTEGER NOT NULL DEFAULT 1,
    "previousSecretSealed" TEXT,
    "previousSecretExpiresAt" TIMESTAMP(3),
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "lastLatencyMs" INTEGER,
    "lastError" TEXT,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "connect_peer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connect_request" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "peerInstallationId" TEXT NOT NULL,
    "peerDisplayName" TEXT NOT NULL,
    "peerAddress" TEXT NOT NULL,
    "peerPublicKey" TEXT NOT NULL,
    "peerKxPublicKey" TEXT NOT NULL,
    "peerFingerprint" TEXT NOT NULL,
    "peerAppVersion" TEXT NOT NULL,
    "peerProtocolVersion" TEXT NOT NULL,
    "verifiedAdminEmail" TEXT,
    "adminVerified" BOOLEAN NOT NULL DEFAULT false,
    "requestedScopes" TEXT[] DEFAULT ARRAY['monitoring:read']::TEXT[],
    "grantedScopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "transportSecurity" TEXT NOT NULL DEFAULT 'http_e2ee',
    "status" TEXT NOT NULL DEFAULT 'pending_approval',
    "remoteRequestId" TEXT,
    "pendingSecretSealed" TEXT,
    "lastError" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "connect_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connect_pairing_code" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "connect_pairing_code_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connect_event" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "peerId" TEXT,
    "peerInstallationId" TEXT,
    "peerName" TEXT,
    "kind" TEXT NOT NULL,
    "detail" TEXT,
    "actorUserId" TEXT,
    "correlationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "connect_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "connect_identity_organizationId_key" ON "connect_identity"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "connect_identity_installationId_key" ON "connect_identity"("installationId");

-- CreateIndex
CREATE INDEX "connect_peer_organizationId_trustStatus_idx" ON "connect_peer"("organizationId", "trustStatus");

-- CreateIndex
CREATE UNIQUE INDEX "connect_peer_organizationId_peerInstallationId_key" ON "connect_peer"("organizationId", "peerInstallationId");

-- CreateIndex
CREATE INDEX "connect_request_organizationId_direction_status_idx" ON "connect_request"("organizationId", "direction", "status");

-- CreateIndex
CREATE INDEX "connect_request_organizationId_peerInstallationId_status_idx" ON "connect_request"("organizationId", "peerInstallationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "connect_pairing_code_codeHash_key" ON "connect_pairing_code"("codeHash");

-- CreateIndex
CREATE INDEX "connect_pairing_code_organizationId_expiresAt_idx" ON "connect_pairing_code"("organizationId", "expiresAt");

-- CreateIndex
CREATE INDEX "connect_event_organizationId_createdAt_idx" ON "connect_event"("organizationId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "connect_identity" ADD CONSTRAINT "connect_identity_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connect_peer" ADD CONSTRAINT "connect_peer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connect_request" ADD CONSTRAINT "connect_request_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connect_pairing_code" ADD CONSTRAINT "connect_pairing_code_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connect_event" ADD CONSTRAINT "connect_event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
