-- Servix Compute Phase 3: hardware inventory, contribution policies, peer grants, capacity snapshots, atomic reservations, allocations, protection events & bounded diagnostic runs.

CREATE TABLE "compute_contribution_policy" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "mode" TEXT NOT NULL DEFAULT 'disabled',
  "maxCpuMillicores" INTEGER NOT NULL DEFAULT 0,
  "maxMemoryBytes" BIGINT NOT NULL DEFAULT 0,
  "maxStorageBytes" BIGINT NOT NULL DEFAULT 0,
  "maxDiskReadBps" BIGINT,
  "maxDiskWriteBps" BIGINT,
  "maxPids" INTEGER NOT NULL DEFAULT 64,
  "minCpuHeadroomPct" INTEGER NOT NULL DEFAULT 25,
  "minAvailableMemoryBytes" BIGINT NOT NULL DEFAULT 1073741824,
  "minFreeStorageBytes" BIGINT NOT NULL DEFAULT 2147483648,
  "maxConcurrentWorkloads" INTEGER NOT NULL DEFAULT 2,
  "allowedWorkloadCategories" TEXT[] NOT NULL DEFAULT ARRAY['diagnostic']::TEXT[],
  "allowedRuntimes" TEXT[] NOT NULL DEFAULT ARRAY['restricted_host']::TEXT[],
  "approvedStoragePaths" TEXT[] NOT NULL DEFAULT ARRAY['/var/lib/servix/compute']::TEXT[],
  "approvedGpuIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "scheduleTimezone" TEXT NOT NULL DEFAULT 'UTC',
  "scheduleWindows" JSONB NOT NULL DEFAULT '[]',
  "windowClosePolicy" TEXT NOT NULL DEFAULT 'drain',
  "protectionMode" TEXT NOT NULL DEFAULT 'balanced',
  "cpuPressureThresholdPct" DOUBLE PRECISION NOT NULL DEFAULT 20,
  "memoryPressureThresholdPct" DOUBLE PRECISION NOT NULL DEFAULT 15,
  "ioPressureThresholdPct" DOUBLE PRECISION NOT NULL DEFAULT 30,
  "recoveryStabilizationSec" INTEGER NOT NULL DEFAULT 30,
  "criticalServices" TEXT[] NOT NULL DEFAULT ARRAY['servix-api', 'servix-host-agent']::TEXT[],
  "emergencyStopActive" BOOLEAN NOT NULL DEFAULT false,
  "emergencyStopReason" TEXT,
  "emergencyStopAt" TIMESTAMP(3),
  "emergencyStopByUserId" TEXT,
  "policyRevision" INTEGER NOT NULL DEFAULT 1,
  "lastAppliedRevision" INTEGER NOT NULL DEFAULT 0,
  "appliedEnforcementState" JSONB,
  "lastModifiedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_contribution_policy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_contribution_policy_organizationId_key" ON "compute_contribution_policy"("organizationId");
CREATE UNIQUE INDEX "compute_contribution_policy_installationId_key" ON "compute_contribution_policy"("installationId");
ALTER TABLE "compute_contribution_policy"
  ADD CONSTRAINT "compute_contribution_policy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_peer_grant" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "peerId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "maxCpuMillicores" INTEGER,
  "maxMemoryBytes" BIGINT,
  "maxStorageBytes" BIGINT,
  "allowedWorkloadCategories" TEXT[] NOT NULL DEFAULT ARRAY['diagnostic']::TEXT[],
  "allowedRuntimes" TEXT[] NOT NULL DEFAULT ARRAY['restricted_host']::TEXT[],
  "grantedByUserId" TEXT,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_peer_grant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_peer_grant_peerId_key" ON "compute_peer_grant"("peerId");
CREATE INDEX "compute_peer_grant_organizationId_enabled_idx" ON "compute_peer_grant"("organizationId", "enabled");
ALTER TABLE "compute_peer_grant"
  ADD CONSTRAINT "compute_peer_grant_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compute_peer_grant"
  ADD CONSTRAINT "compute_peer_grant_peerId_fkey" FOREIGN KEY ("peerId") REFERENCES "connect_peer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_node_inventory" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "isLocal" BOOLEAN NOT NULL DEFAULT false,
  "serverName" TEXT NOT NULL,
  "osName" TEXT NOT NULL,
  "kernelVersion" TEXT NOT NULL,
  "arch" TEXT NOT NULL,
  "servixVersion" TEXT NOT NULL,
  "computeProtocolVersion" TEXT NOT NULL DEFAULT '1.0',
  "inventory" JSONB NOT NULL,
  "capabilities" JSONB NOT NULL,
  "telemetryComplete" BOOLEAN NOT NULL DEFAULT false,
  "collectedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_node_inventory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_node_inventory_organizationId_installationId_key" ON "compute_node_inventory"("organizationId", "installationId");
CREATE INDEX "compute_node_inventory_organizationId_collectedAt_idx" ON "compute_node_inventory"("organizationId", "collectedAt" DESC);
ALTER TABLE "compute_node_inventory"
  ADD CONSTRAINT "compute_node_inventory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_capacity_snapshot" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "isLocal" BOOLEAN NOT NULL DEFAULT false,
  "snapshotSequence" INTEGER NOT NULL DEFAULT 0,
  "snapshotTimestamp" TIMESTAMP(3) NOT NULL,
  "ttlSec" INTEGER NOT NULL DEFAULT 60,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "policyRevision" INTEGER NOT NULL DEFAULT 1,
  "contributionEnabled" BOOLEAN NOT NULL DEFAULT false,
  "contributionMode" TEXT NOT NULL DEFAULT 'disabled',
  "protectionState" TEXT NOT NULL DEFAULT 'disabled',
  "capacity" JSONB NOT NULL,
  "supportedRuntimes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "reasonCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_capacity_snapshot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_capacity_snapshot_organizationId_installationId_key" ON "compute_capacity_snapshot"("organizationId", "installationId");
CREATE INDEX "compute_capacity_snapshot_organizationId_expiresAt_idx" ON "compute_capacity_snapshot"("organizationId", "expiresAt");
ALTER TABLE "compute_capacity_snapshot"
  ADD CONSTRAINT "compute_capacity_snapshot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_reservation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "requestingInstallationId" TEXT NOT NULL,
  "destinationInstallationId" TEXT NOT NULL,
  "workloadCategory" TEXT NOT NULL DEFAULT 'diagnostic',
  "runtime" TEXT NOT NULL DEFAULT 'restricted_host',
  "cpuMillicores" INTEGER NOT NULL,
  "memoryBytes" BIGINT NOT NULL,
  "storageBytes" BIGINT NOT NULL DEFAULT 0,
  "diskReadBps" BIGINT,
  "diskWriteBps" BIGINT,
  "pidsLimit" INTEGER NOT NULL DEFAULT 32,
  "policyRevision" INTEGER NOT NULL DEFAULT 1,
  "state" TEXT NOT NULL DEFAULT 'requested',
  "rejectionReason" TEXT,
  "revokedReason" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "renewedAt" TIMESTAMP(3),
  "releasedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_reservation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_reservation_organizationId_destinationInstallationId_re_key" ON "compute_reservation"("organizationId", "destinationInstallationId", "requestingInstallationId", "idempotencyKey");
CREATE INDEX "compute_reservation_organizationId_destinationInstallationId_st_idx" ON "compute_reservation"("organizationId", "destinationInstallationId", "state");
CREATE INDEX "compute_reservation_organizationId_expiresAt_idx" ON "compute_reservation"("organizationId", "expiresAt");
ALTER TABLE "compute_reservation"
  ADD CONSTRAINT "compute_reservation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_allocation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "reservationId" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "runtime" TEXT NOT NULL,
  "workloadCategory" TEXT NOT NULL,
  "cgroupPath" TEXT,
  "systemdUnit" TEXT,
  "containerId" TEXT,
  "tempDir" TEXT,
  "executionIdentity" TEXT,
  "appliedLimits" JSONB,
  "measuredUsage" JSONB,
  "oomKillCount" INTEGER NOT NULL DEFAULT 0,
  "state" TEXT NOT NULL DEFAULT 'preparing',
  "cleanupStatus" TEXT NOT NULL DEFAULT 'pending',
  "cleanupDetail" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  "cleanedUpAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_allocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_allocation_reservationId_key" ON "compute_allocation"("reservationId");
CREATE INDEX "compute_allocation_organizationId_installationId_state_idx" ON "compute_allocation"("organizationId", "installationId", "state");
ALTER TABLE "compute_allocation"
  ADD CONSTRAINT "compute_allocation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compute_allocation"
  ADD CONSTRAINT "compute_allocation_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "compute_reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_protection_event" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "previousState" TEXT,
  "nextState" TEXT,
  "detail" TEXT NOT NULL,
  "metrics" JSONB,
  "reservationId" TEXT,
  "allocationId" TEXT,
  "actorUserId" TEXT,
  "correlationId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "compute_protection_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "compute_protection_event_organizationId_installationId_create_idx" ON "compute_protection_event"("organizationId", "installationId", "createdAt" DESC);
ALTER TABLE "compute_protection_event"
  ADD CONSTRAINT "compute_protection_event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_diagnostic_run" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "template" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "destinationInstallationId" TEXT NOT NULL,
  "runtime" TEXT NOT NULL DEFAULT 'restricted_host',
  "requestedCpuMillicores" INTEGER NOT NULL,
  "requestedMemoryBytes" BIGINT NOT NULL,
  "requestedStorageBytes" BIGINT NOT NULL,
  "requestedDiskReadBps" BIGINT,
  "requestedDiskWriteBps" BIGINT,
  "requestedPidsLimit" INTEGER NOT NULL,
  "maxDurationSec" INTEGER NOT NULL,
  "reservationId" TEXT,
  "allocationId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'queued',
  "expectedBehavior" TEXT NOT NULL,
  "measurements" JSONB,
  "cleanupStatus" TEXT NOT NULL DEFAULT 'pending',
  "logs" JSONB NOT NULL DEFAULT '[]',
  "errorMessage" TEXT,
  "initiatedByUserId" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_diagnostic_run_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "compute_diagnostic_run_organizationId_destinationInstallation_idx" ON "compute_diagnostic_run"("organizationId", "destinationInstallationId", "createdAt" DESC);
ALTER TABLE "compute_diagnostic_run"
  ADD CONSTRAINT "compute_diagnostic_run_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
