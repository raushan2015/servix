ALTER TABLE "connect_operation" ADD COLUMN "requestFingerprint" TEXT;
ALTER TABLE "compute_workload"
  ADD COLUMN "remoteAttemptId" TEXT,
  ADD COLUMN "remoteReservationId" TEXT;
ALTER TABLE "compute_service_replica" ADD COLUMN "leaseExpiresAt" TIMESTAMP(3);
ALTER TABLE "compute_workload_partition"
  ADD COLUMN "producingAttemptId" TEXT,
  ADD COLUMN "producingClaimVersion" INTEGER;
ALTER TABLE "compute_reservation" ADD COLUMN "stagedInputs" JSONB;
CREATE UNIQUE INDEX "compute_workload_remoteReservationId_key" ON "compute_workload"("remoteReservationId");
ALTER TABLE "compute_scheduler_config" ADD COLUMN "pendingSharingAction" TEXT;
ALTER TABLE "compute_workload" ADD COLUMN "transferDurationMs" INTEGER;
