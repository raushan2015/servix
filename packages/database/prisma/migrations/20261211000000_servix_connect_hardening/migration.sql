-- Servix Connect hardening: immediate secret erasure on revocation, crash-safe 2-phase rotation, and explicit per-connection user grants.

ALTER TABLE "connect_peer"
  ALTER COLUMN "peerSecretSealed" DROP NOT NULL,
  ADD COLUMN "pendingSecretSealed" TEXT,
  ADD COLUMN "pendingCredentialVersion" INTEGER;

CREATE TABLE "connect_peer_grant" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "peerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "grantedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "connect_peer_grant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "connect_peer_grant_peerId_userId_key" ON "connect_peer_grant"("peerId", "userId");
CREATE INDEX "connect_peer_grant_organizationId_userId_idx" ON "connect_peer_grant"("organizationId", "userId");

ALTER TABLE "connect_peer_grant"
  ADD CONSTRAINT "connect_peer_grant_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "connect_peer_grant"
  ADD CONSTRAINT "connect_peer_grant_peerId_fkey" FOREIGN KEY ("peerId") REFERENCES "connect_peer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "connect_peer_grant"
  ADD CONSTRAINT "connect_peer_grant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
