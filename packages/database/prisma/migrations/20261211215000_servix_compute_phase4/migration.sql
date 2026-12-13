-- Servix Compute Phase 4: General-Purpose Cooperative Distributed Execution & Automatic Scheduling
CREATE TABLE "compute_scheduler_config" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'disabled',
  "consumptionEnabled" BOOLEAN NOT NULL DEFAULT false,
  "assistanceEnabled" BOOLEAN NOT NULL DEFAULT false,
  "workStealingEnabled" BOOLEAN NOT NULL DEFAULT false,
  "allowedProviders" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "cpuOverloadThresholdPct" DOUBLE PRECISION NOT NULL DEFAULT 80,
  "memoryOverloadThresholdMb" INTEGER NOT NULL DEFAULT 1024,
  "cpuPsiOverloadThreshold" DOUBLE PRECISION NOT NULL DEFAULT 25,
  "queueBacklogThreshold" INTEGER NOT NULL DEFAULT 3,
  "queueWaitThresholdSec" INTEGER NOT NULL DEFAULT 15,
  "sustainedSampleCount" INTEGER NOT NULL DEFAULT 2,
  "cooldownSec" INTEGER NOT NULL DEFAULT 30,
  "recoveryHysteresisSec" INTEGER NOT NULL DEFAULT 30,
  "maxInboundPerPeer" INTEGER NOT NULL DEFAULT 4,
  "minEstimatedBenefitMs" INTEGER NOT NULL DEFAULT 500,
  "currentOverloadState" TEXT NOT NULL DEFAULT 'normal',
  "overloadSince" TIMESTAMP(3),
  "lastAssistanceAt" TIMESTAMP(3),
  "lastEvaluatedAt" TIMESTAMP(3),
  "configRevision" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_scheduler_config_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_scheduler_config_organizationId_key" ON "compute_scheduler_config"("organizationId");
CREATE UNIQUE INDEX "compute_scheduler_config_installationId_key" ON "compute_scheduler_config"("installationId");
ALTER TABLE "compute_scheduler_config"
  ADD CONSTRAINT "compute_scheduler_config_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_workload_batch" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "originInstallationId" TEXT NOT NULL,
  "ownerUserId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'batch',
  "totalTasks" INTEGER NOT NULL DEFAULT 0,
  "completedTasks" INTEGER NOT NULL DEFAULT 0,
  "failedTasks" INTEGER NOT NULL DEFAULT 0,
  "cancelledTasks" INTEGER NOT NULL DEFAULT 0,
  "preserveOrder" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT 'queued',
  "manifestSummary" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_workload_batch_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "compute_workload_batch_organizationId_createdAt_idx" ON "compute_workload_batch"("organizationId", "createdAt" DESC);
ALTER TABLE "compute_workload_batch"
  ADD CONSTRAINT "compute_workload_batch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_workload" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "originInstallationId" TEXT NOT NULL,
  "executionInstallationId" TEXT,
  "batchId" TEXT,
  "ownerUserId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'general',
  "runtime" TEXT NOT NULL DEFAULT 'docker',
  "image" TEXT NOT NULL,
  "imageDigest" TEXT NOT NULL,
  "command" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "arguments" JSONB NOT NULL DEFAULT '[]',
  "envVarsEncrypted" TEXT,
  "inputArtifacts" JSONB NOT NULL DEFAULT '[]',
  "outputDeclarations" JSONB NOT NULL DEFAULT '[]',
  "cpuMillicores" INTEGER NOT NULL,
  "memoryBytes" BIGINT NOT NULL,
  "storageBytes" BIGINT NOT NULL DEFAULT 16777216,
  "diskReadBps" BIGINT,
  "diskWriteBps" BIGINT,
  "pidsLimit" INTEGER NOT NULL DEFAULT 32,
  "requiredArch" TEXT,
  "maxDurationSec" INTEGER NOT NULL DEFAULT 120,
  "priority" INTEGER NOT NULL DEFAULT 50,
  "capabilities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "distributionStrategy" TEXT NOT NULL DEFAULT 'offload_single',
  "networkAccess" TEXT NOT NULL DEFAULT 'none',
  "allowedDestinations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "maxRetries" INTEGER NOT NULL DEFAULT 2,
  "retryCount" INTEGER NOT NULL DEFAULT 0,
  "state" TEXT NOT NULL DEFAULT 'submitted',
  "failureReason" TEXT,
  "workStealEligible" BOOLEAN NOT NULL DEFAULT true,
  "hopCount" INTEGER NOT NULL DEFAULT 0,
  "allowForwarding" BOOLEAN NOT NULL DEFAULT false,
  "remoteOriginPeerInstallationId" TEXT,
  "secretNames" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "outputManifest" JSONB NOT NULL DEFAULT '[]',
  "resultSummary" JSONB,
  "logsTail" TEXT,
  "queuedAt" TIMESTAMP(3),
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_workload_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_workload_organizationId_originInstallationId_idempote_key" ON "compute_workload"("organizationId", "originInstallationId", "idempotencyKey");
CREATE INDEX "compute_workload_organizationId_state_priority_createdAt_idx" ON "compute_workload"("organizationId", "state", "priority" DESC, "createdAt");
CREATE INDEX "compute_workload_organizationId_batchId_idx" ON "compute_workload"("organizationId", "batchId");
ALTER TABLE "compute_workload"
  ADD CONSTRAINT "compute_workload_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compute_workload"
  ADD CONSTRAINT "compute_workload_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "compute_workload_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "compute_workload_dependency" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "workloadId" TEXT NOT NULL,
  "dependsOnWorkloadId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "compute_workload_dependency_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_workload_dependency_workloadId_dependsOnWorkloadId_key" ON "compute_workload_dependency"("workloadId", "dependsOnWorkloadId");
CREATE INDEX "compute_workload_dependency_organizationId_dependsOnWorkloadI_idx" ON "compute_workload_dependency"("organizationId", "dependsOnWorkloadId");
ALTER TABLE "compute_workload_dependency"
  ADD CONSTRAINT "compute_workload_dependency_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compute_workload_dependency"
  ADD CONSTRAINT "compute_workload_dependency_workloadId_fkey" FOREIGN KEY ("workloadId") REFERENCES "compute_workload"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compute_workload_dependency"
  ADD CONSTRAINT "compute_workload_dependency_dependsOnWorkloadId_fkey" FOREIGN KEY ("dependsOnWorkloadId") REFERENCES "compute_workload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_execution_attempt" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "workloadId" TEXT NOT NULL,
  "attemptNumber" INTEGER NOT NULL,
  "executionInstallationId" TEXT NOT NULL,
  "peerId" TEXT,
  "reservationId" TEXT,
  "allocationId" TEXT,
  "state" TEXT NOT NULL DEFAULT 'preparing',
  "outcomeCertainty" TEXT NOT NULL DEFAULT 'known',
  "fenced" BOOLEAN NOT NULL DEFAULT false,
  "cleanupStatus" TEXT NOT NULL DEFAULT 'pending',
  "exitCode" INTEGER,
  "logs" TEXT,
  "outputManifest" JSONB NOT NULL DEFAULT '[]',
  "resourceUsage" JSONB,
  "failureReason" TEXT,
  "startedAt" TIMESTAMP(3),
  "endedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_execution_attempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compute_execution_attempt_workloadId_attemptNumber_key" ON "compute_execution_attempt"("workloadId", "attemptNumber");
CREATE INDEX "compute_execution_attempt_organizationId_executionInstallatio_idx" ON "compute_execution_attempt"("organizationId", "executionInstallationId", "state");
ALTER TABLE "compute_execution_attempt"
  ADD CONSTRAINT "compute_execution_attempt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compute_execution_attempt"
  ADD CONSTRAINT "compute_execution_attempt_workloadId_fkey" FOREIGN KEY ("workloadId") REFERENCES "compute_workload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_artifact" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "workloadId" TEXT NOT NULL,
  "direction" TEXT NOT NULL,
  "relativePath" TEXT NOT NULL,
  "sha256" TEXT NOT NULL,
  "sizeBytes" BIGINT NOT NULL,
  "format" TEXT NOT NULL DEFAULT 'file',
  "storageRef" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "compute_artifact_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "compute_artifact_organizationId_workloadId_direction_idx" ON "compute_artifact"("organizationId", "workloadId", "direction");
ALTER TABLE "compute_artifact"
  ADD CONSTRAINT "compute_artifact_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compute_artifact"
  ADD CONSTRAINT "compute_artifact_workloadId_fkey" FOREIGN KEY ("workloadId") REFERENCES "compute_workload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_workload_event" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "workloadId" TEXT NOT NULL,
  "attemptId" TEXT,
  "eventType" TEXT NOT NULL,
  "previousState" TEXT,
  "nextState" TEXT,
  "actorInstallationId" TEXT NOT NULL,
  "detail" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "compute_workload_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "compute_workload_event_organizationId_workloadId_createdAt_idx" ON "compute_workload_event"("organizationId", "workloadId", "createdAt" DESC);
ALTER TABLE "compute_workload_event"
  ADD CONSTRAINT "compute_workload_event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compute_workload_event"
  ADD CONSTRAINT "compute_workload_event_workloadId_fkey" FOREIGN KEY ("workloadId") REFERENCES "compute_workload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_scheduling_decision" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "workloadId" TEXT,
  "trigger" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "selectedInstallationId" TEXT,
  "selectedPeerId" TEXT,
  "decision" TEXT NOT NULL,
  "score" DOUBLE PRECISION,
  "reason" TEXT NOT NULL,
  "candidates" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "compute_scheduling_decision_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "compute_scheduling_decision_organizationId_createdAt_idx" ON "compute_scheduling_decision"("organizationId", "createdAt" DESC);
ALTER TABLE "compute_scheduling_decision"
  ADD CONSTRAINT "compute_scheduling_decision_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compute_assistance_session" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "localInstallationId" TEXT NOT NULL,
  "remoteInstallationId" TEXT NOT NULL,
  "peerId" TEXT,
  "state" TEXT NOT NULL DEFAULT 'active',
  "tasksTransferred" INTEGER NOT NULL DEFAULT 0,
  "tasksCompleted" INTEGER NOT NULL DEFAULT 0,
  "cpuMillicoresContributed" INTEGER NOT NULL DEFAULT 0,
  "memoryBytesContributed" BIGINT NOT NULL DEFAULT 0,
  "transferOverheadMs" INTEGER NOT NULL DEFAULT 0,
  "reclamationEvents" INTEGER NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "compute_assistance_session_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "compute_assistance_session_organizationId_role_state_idx" ON "compute_assistance_session"("organizationId", "role", "state");
ALTER TABLE "compute_assistance_session"
  ADD CONSTRAINT "compute_assistance_session_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
