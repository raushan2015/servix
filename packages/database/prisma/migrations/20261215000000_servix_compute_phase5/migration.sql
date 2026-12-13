-- Servix Compute Phase 5: Intelligent Splitting, Adapters, Profiling, Service Replication & Load Balancing

ALTER TABLE "compute_scheduler_config"
  ADD COLUMN "partitioningEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "serviceReplicationEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "serviceLoadBalancingEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "speculativeExecutionEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "maxPartitionsPerWorkload" INTEGER NOT NULL DEFAULT 32,
  ADD COLUMN "minPartitionDurationMs" INTEGER NOT NULL DEFAULT 500,
  ADD COLUMN "maxTransferOverheadPct" DOUBLE PRECISION NOT NULL DEFAULT 40,
  ADD COLUMN "stragglerSlowdownRatio" DOUBLE PRECISION NOT NULL DEFAULT 2.5;

ALTER TABLE "compute_workload"
  ADD COLUMN "parentPlanId" TEXT,
  ADD COLUMN "partitionId" TEXT,
  ADD COLUMN "adapterId" TEXT,
  ADD COLUMN "adapterVersion" TEXT,
  ADD COLUMN "operation" TEXT,
  ADD COLUMN "isPartition" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "partitionOrder" INTEGER,
  ADD COLUMN "configRevisionAtClaim" INTEGER;

CREATE TABLE "compute_workload_plan" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "originInstallationId" TEXT NOT NULL,
  "ownerUserId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "adapterId" TEXT,
  "adapterVersion" TEXT,
  "category" TEXT NOT NULL DEFAULT 'general',
  "operation" TEXT NOT NULL,
  "logicalSpec" JSONB NOT NULL,
  "chosenPlan" TEXT NOT NULL DEFAULT 'local_only',
  "partitionStrategy" TEXT NOT NULL DEFAULT 'item',
  "aggregationStrategy" TEXT NOT NULL DEFAULT 'file_collection',
  "compatible" BOOLEAN NOT NULL DEFAULT false,
  "capabilities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "totalItems" INTEGER NOT NULL DEFAULT 0,
  "partitionCount" INTEGER NOT NULL DEFAULT 0,
  "estimatedLocalMs" INTEGER,
  "estimatedDistributedMs" INTEGER,
  "estimatedTransferMs" INTEGER NOT NULL DEFAULT 0,
  "estimatedImprovementPct" DOUBLE PRECISION,
  "predictionConfidence" TEXT NOT NULL DEFAULT 'unknown',
  "actualDurationMs" INTEGER,
  "totalTransferredBytes" BIGINT NOT NULL DEFAULT 0,
  "partitioningOverheadMs" INTEGER NOT NULL DEFAULT 0,
  "aggregationOverheadMs" INTEGER NOT NULL DEFAULT 0,
  "schedulingOverheadMs" INTEGER NOT NULL DEFAULT 0,
  "state" TEXT NOT NULL DEFAULT 'planned',
  "selectedDestinations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "reason" TEXT NOT NULL,
  "outputChecksumSha256" TEXT,
  "outputSummary" JSONB,
  "planCandidates" JSONB NOT NULL DEFAULT '[]',
  "confidenceBreakdown" JSONB NOT NULL DEFAULT '{}',
  "configRevision" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "compute_workload_plan_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_workload_plan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "compute_workload_plan_organizationId_createdAt_idx" ON "compute_workload_plan"("organizationId", "createdAt" DESC);

CREATE TABLE "compute_workload_partition" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "partitionId" TEXT NOT NULL,
  "partitionIndex" INTEGER NOT NULL,
  "strategy" TEXT NOT NULL,
  "assignedInstallationId" TEXT NOT NULL,
  "rangeStart" INTEGER NOT NULL,
  "rangeEnd" INTEGER NOT NULL,
  "dependsOn" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "childWorkloadId" TEXT,
  "state" TEXT NOT NULL DEFAULT 'planned',
  "claimVersion" INTEGER NOT NULL DEFAULT 0,
  "estimatedDurationMs" INTEGER NOT NULL DEFAULT 0,
  "actualDurationMs" INTEGER,
  "inputBytes" BIGINT NOT NULL DEFAULT 0,
  "outputBytes" BIGINT,
  "partialChecksumSha256" TEXT,
  "partialOutput" JSONB,
  "failureReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "compute_workload_partition_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_workload_partition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "compute_workload_partition_planId_fkey" FOREIGN KEY ("planId") REFERENCES "compute_workload_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "compute_workload_partition_planId_partitionId_key" ON "compute_workload_partition"("planId", "partitionId");
CREATE INDEX "compute_workload_partition_organizationId_childWorkloadId_idx" ON "compute_workload_partition"("organizationId", "childWorkloadId");

CREATE TABLE "compute_task_graph_stage" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "stageType" TEXT NOT NULL,
  "dependsOn" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "estimatedDurationMs" INTEGER NOT NULL DEFAULT 0,
  "state" TEXT NOT NULL DEFAULT 'pending',
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "compute_task_graph_stage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_task_graph_stage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "compute_task_graph_stage_planId_fkey" FOREIGN KEY ("planId") REFERENCES "compute_workload_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "compute_task_graph_stage_planId_stageId_key" ON "compute_task_graph_stage"("planId", "stageId");

CREATE TABLE "compute_aggregation_attempt" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "strategy" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "outputChecksumSha256" TEXT,
  "aggregationMs" INTEGER,
  "error" TEXT,
  "resultSummary" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "compute_aggregation_attempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_aggregation_attempt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "compute_aggregation_attempt_planId_fkey" FOREIGN KEY ("planId") REFERENCES "compute_workload_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "compute_aggregation_attempt_organizationId_planId_createdAt_idx" ON "compute_aggregation_attempt"("organizationId", "planId", "createdAt" DESC);

CREATE TABLE "compute_workload_profile" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "adapterId" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "imageDigest" TEXT NOT NULL,
  "arch" TEXT NOT NULL,
  "sampleCount" INTEGER NOT NULL DEFAULT 0,
  "avgExecutionMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "p95ExecutionMs" DOUBLE PRECISION,
  "avgTransferMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "avgPrepMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "avgAggregationMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "avgThroughputItemsPerSec" DOUBLE PRECISION,
  "failureCount" INTEGER NOT NULL DEFAULT 0,
  "preemptionCount" INTEGER NOT NULL DEFAULT 0,
  "predictionConfidence" TEXT NOT NULL DEFAULT 'unknown',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "compute_workload_profile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_workload_profile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "compute_workload_profile_organizationId_adapterId_operation_im_key" ON "compute_workload_profile"("organizationId", "adapterId", "operation", "imageDigest", "arch");

CREATE TABLE "compute_performance_sample" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "planId" TEXT,
  "workloadId" TEXT,
  "installationId" TEXT NOT NULL,
  "adapterId" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "imageDigest" TEXT NOT NULL,
  "arch" TEXT NOT NULL,
  "inputBytes" BIGINT NOT NULL DEFAULT 0,
  "partitionItems" INTEGER NOT NULL DEFAULT 1,
  "cpuMillicores" INTEGER NOT NULL,
  "memoryBytes" BIGINT NOT NULL,
  "queueDelayMs" INTEGER NOT NULL DEFAULT 0,
  "prepDurationMs" INTEGER NOT NULL DEFAULT 0,
  "executionMs" INTEGER NOT NULL,
  "transferMs" INTEGER NOT NULL DEFAULT 0,
  "aggregationMs" INTEGER NOT NULL DEFAULT 0,
  "failed" BOOLEAN NOT NULL DEFAULT false,
  "preempted" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "compute_performance_sample_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_performance_sample_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "compute_performance_sample_organizationId_adapterId_operation_idx" ON "compute_performance_sample"("organizationId", "adapterId", "operation", "createdAt" DESC);

CREATE TABLE "compute_registered_service" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "originInstallationId" TEXT NOT NULL,
  "ownerUserId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "image" TEXT NOT NULL,
  "imageDigest" TEXT NOT NULL,
  "servicePort" INTEGER NOT NULL,
  "healthCheckPath" TEXT NOT NULL DEFAULT '/health',
  "command" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "arguments" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "envVarsEncrypted" TEXT,
  "secretNames" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "cpuMillicores" INTEGER NOT NULL DEFAULT 500,
  "memoryBytes" BIGINT NOT NULL DEFAULT 134217728,
  "minReplicas" INTEGER NOT NULL DEFAULT 1,
  "maxReplicas" INTEGER NOT NULL DEFAULT 4,
  "targetLatencyMs" INTEGER NOT NULL DEFAULT 250,
  "scaleOutCpuPct" DOUBLE PRECISION NOT NULL DEFAULT 75,
  "scaleOutCooldownSec" INTEGER NOT NULL DEFAULT 30,
  "scaleInCooldownSec" INTEGER NOT NULL DEFAULT 60,
  "routingStrategy" TEXT NOT NULL DEFAULT 'local_preferred',
  "allowedDestinations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "stateOwnership" TEXT NOT NULL DEFAULT 'shared_stateless',
  "lastScaledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "compute_registered_service_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_registered_service_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "compute_registered_service_organizationId_name_key" ON "compute_registered_service"("organizationId", "name");

CREATE TABLE "compute_service_replica" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "peerId" TEXT,
  "isLocal" BOOLEAN NOT NULL DEFAULT true,
  "reservationId" TEXT,
  "allocationId" TEXT,
  "endpointHost" TEXT NOT NULL DEFAULT '127.0.0.1',
  "endpointPort" INTEGER,
  "state" TEXT NOT NULL DEFAULT 'starting',
  "healthStatus" TEXT NOT NULL DEFAULT 'unknown',
  "weight" INTEGER NOT NULL DEFAULT 100,
  "activeConnections" INTEGER NOT NULL DEFAULT 0,
  "requestsServed" INTEGER NOT NULL DEFAULT 0,
  "errorCount" INTEGER NOT NULL DEFAULT 0,
  "avgLatencyMs" DOUBLE PRECISION,
  "lastHealthCheckAt" TIMESTAMP(3),
  "configRevision" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "compute_service_replica_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_service_replica_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "compute_service_replica_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "compute_registered_service"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "compute_service_replica_organizationId_serviceId_state_idx" ON "compute_service_replica"("organizationId", "serviceId", "state");

CREATE TABLE "compute_routing_state" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "backendKind" TEXT NOT NULL DEFAULT 'servix_l7_builtin',
  "healthyEndpoints" JSONB NOT NULL DEFAULT '[]',
  "drainingEndpoints" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "haproxyConfigPreview" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "compute_routing_state_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_routing_state_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "compute_routing_state_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "compute_registered_service"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "compute_routing_state_serviceId_key" ON "compute_routing_state"("serviceId");

CREATE TABLE "compute_benchmark_run" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "suiteName" TEXT NOT NULL,
  "adapterId" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "itemCount" INTEGER NOT NULL,
  "workloadInputBytes" BIGINT NOT NULL DEFAULT 0,
  "resourceSharingEnabled" BOOLEAN NOT NULL DEFAULT false,
  "networkProfile" TEXT NOT NULL DEFAULT 'default',
  "localDurationMs" INTEGER NOT NULL,
  "distributedDurationMs" INTEGER,
  "estimatedLocalBaselineMs" INTEGER,
  "speedupRatio" DOUBLE PRECISION,
  "totalTransferredBytes" BIGINT NOT NULL DEFAULT 0,
  "partitioningOverheadMs" INTEGER NOT NULL DEFAULT 0,
  "schedulingOverheadMs" INTEGER NOT NULL DEFAULT 0,
  "prepOverheadMs" INTEGER NOT NULL DEFAULT 0,
  "aggregationOverheadMs" INTEGER NOT NULL DEFAULT 0,
  "reclamationEvents" INTEGER NOT NULL DEFAULT 0,
  "retainedLocalReason" TEXT,
  "outputVerified" BOOLEAN NOT NULL DEFAULT true,
  "details" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "compute_benchmark_run_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compute_benchmark_run_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "compute_benchmark_run_organizationId_createdAt_idx" ON "compute_benchmark_run"("organizationId", "createdAt" DESC);
