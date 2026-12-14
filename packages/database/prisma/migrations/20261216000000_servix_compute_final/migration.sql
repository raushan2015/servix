-- Servix Compute Final Phase: Actual Distributed Execution, GPU Placement, Migration & Honest Performance Accounting

ALTER TABLE "compute_contribution_policy"
  ADD COLUMN "gpuEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "maxGpuMemoryBytes" BIGINT NOT NULL DEFAULT 0;

ALTER TABLE "compute_reservation"
  ADD COLUMN "gpuCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "gpuMemoryBytes" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "allocatedGpuIndices" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

ALTER TABLE "compute_scheduler_config"
  ADD COLUMN "migrationEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "automaticSchedulingEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "routingBackend" TEXT NOT NULL DEFAULT 'servix_l7_builtin';

ALTER TABLE "compute_workload"
  ADD COLUMN "gpuCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "gpuMemoryBytes" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "gpuVendor" TEXT,
  ADD COLUMN "bytesTransferred" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "prepDurationMs" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "compute_workload_plan"
  ADD COLUMN "executionMode" TEXT NOT NULL DEFAULT 'distributed_isolated',
  ADD COLUMN "estimatedTransferBytes" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "measuredLocalBaselineMs" INTEGER,
  ADD COLUMN "measuredDistributedMs" INTEGER;

ALTER TABLE "compute_workload_partition"
  ADD COLUMN "plannedInstallationId" TEXT,
  ADD COLUMN "actualInstallationId" TEXT,
  ADD COLUMN "estimatedTransferBytes" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "actualTransferredBytes" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "executionOrigin" TEXT,
  ADD COLUMN "failureCount" INTEGER NOT NULL DEFAULT 0;

UPDATE "compute_workload_partition"
SET "plannedInstallationId" = "assignedInstallationId"
WHERE "plannedInstallationId" IS NULL;

ALTER TABLE "compute_performance_sample"
  ADD COLUMN "actualTransferredBytes" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "sampleOrigin" TEXT NOT NULL DEFAULT 'actual_isolated',
  ADD COLUMN "invalidated" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "invalidationReason" TEXT;

-- Mark pre-Final-Phase samples created without an actual child isolated workloadId as legacy references
UPDATE "compute_performance_sample"
SET
  "sampleOrigin" = 'legacy_reference',
  "invalidated" = true,
  "invalidationReason" = 'Pre-Final-Phase sample recorded without isolated child execution attempt verification'
WHERE "workloadId" IS NULL AND "invalidated" = false;

ALTER TABLE "compute_routing_state"
  ADD COLUMN "haproxyConfigPath" TEXT,
  ADD COLUMN "lastAppliedAt" TIMESTAMP(3),
  ADD COLUMN "lastApplyError" TEXT;

CREATE TABLE "compute_migration" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "sourceInstallationId" TEXT NOT NULL,
  "destinationInstallationId" TEXT NOT NULL,
  "peerId" TEXT,
  "targetKind" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "strategy" TEXT NOT NULL,
  "live" BOOLEAN NOT NULL DEFAULT false,
  "state" TEXT NOT NULL DEFAULT 'planned',
  "reservationId" TEXT,
  "sourceReservationId" TEXT,
  "newWorkloadId" TEXT,
  "checkpointDigest" TEXT,
  "stateBytesTransferred" BIGINT NOT NULL DEFAULT 0,
  "compatibilityReport" JSONB NOT NULL DEFAULT '{}',
  "reason" TEXT NOT NULL DEFAULT '',
  "error" TEXT,
  "configRevision" INTEGER NOT NULL DEFAULT 1,
  "initiatedByUserId" TEXT,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "compute_migration_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_migration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "compute_migration_organizationId_createdAt_idx" ON "compute_migration"("organizationId", "createdAt" DESC);
CREATE INDEX "compute_migration_organizationId_state_idx" ON "compute_migration"("organizationId", "state");
