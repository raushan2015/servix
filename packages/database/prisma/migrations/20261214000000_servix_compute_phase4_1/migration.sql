-- Servix Compute Phase 4.1: Conservative Defaults, Image Prep Policy, Artifact Streaming & Multi-Resource Overload

ALTER TABLE "compute_contribution_policy"
  ADD COLUMN "allowImagePull" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "approvedRegistries" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "approvedImagePatterns" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "maxImageCacheBytes" BIGINT NOT NULL DEFAULT 4294967296,
  ADD COLUMN "maxConcurrentImagePulls" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "maxArtifactCacheBytes" BIGINT NOT NULL DEFAULT 2147483648,
  ADD COLUMN "maxPeerTransferBps" BIGINT;

ALTER TABLE "compute_scheduler_config"
  ADD COLUMN "resourceSharingEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "memoryPsiOverloadThreshold" DOUBLE PRECISION NOT NULL DEFAULT 15,
  ADD COLUMN "ioPsiOverloadThreshold" DOUBLE PRECISION NOT NULL DEFAULT 25,
  ADD COLUMN "networkUtilizationThresholdPct" DOUBLE PRECISION NOT NULL DEFAULT 85,
  ADD COLUMN "diskLatencyThresholdMs" DOUBLE PRECISION NOT NULL DEFAULT 50,
  ADD COLUMN "minStorageFreePct" DOUBLE PRECISION NOT NULL DEFAULT 10,
  ADD COLUMN "minEstimatedImprovementPct" DOUBLE PRECISION NOT NULL DEFAULT 10;

ALTER TABLE "compute_workload"
  ALTER COLUMN "distributionStrategy" SET DEFAULT 'local_only',
  ALTER COLUMN "maxRetries" SET DEFAULT 0,
  ALTER COLUMN "workStealEligible" SET DEFAULT false,
  ADD COLUMN "sideEffects" TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN "idempotent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "duplicateExecutionTolerant" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "stateOwnership" TEXT NOT NULL DEFAULT 'external_stateful',
  ADD COLUMN "checkpointSupport" TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN "preemptionBehavior" TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN "dataLocality" TEXT NOT NULL DEFAULT 'strict_local',
  ADD COLUMN "claimVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "activeAttemptId" TEXT;

ALTER TABLE "compute_artifact"
  ADD COLUMN "transferMode" TEXT NOT NULL DEFAULT 'inline',
  ADD COLUMN "transferStatus" TEXT NOT NULL DEFAULT 'complete',
  ADD COLUMN "bytesTransferred" BIGINT NOT NULL DEFAULT 0;
