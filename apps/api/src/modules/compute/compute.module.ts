// Author: RAUSHAN KUMAR CHAUDHARY
import { CiController } from './ci/ci.controller.js';
import { CiLeasesService } from './ci/ci-leases.service.js';
import { CiQuery } from './ci/queries/ci.query.js';
import { CiRepositoriesQuery } from './ci/queries/ci-repositories.query.js';
import { SaveCiCommand } from './ci/commands/save-ci.command.js';
import { Module } from '@nestjs/common';
import { ConnectModule } from '../connect/connect.module.js';
import { GetComputeCapacityQuery } from './capacity/queries/get-capacity.query.js';
import { GetComputePoolQuery } from './capacity/queries/get-pool.query.js';
import { ComputePeerController } from './compute-peer.controller.js';
import { ComputeController } from './compute.controller.js';
import { CancelComputeDiagnosticCommand } from './diagnostics/commands/cancel-diagnostic.command.js';
import { RunComputeDiagnosticCommand } from './diagnostics/commands/run-diagnostic.command.js';
import { ListComputeDiagnosticsQuery } from './diagnostics/queries/list-diagnostics.query.js';
import { GetLocalInventoryQuery } from './inventory/queries/get-local-inventory.query.js';
import { HandlePeerComputeCapacityCommand } from './peer/commands/handle-peer-capacity.command.js';
import { SyncPeerComputeCapacityCommand } from './peer/commands/sync-peer-capacity.command.js';
import { UpdateComputePolicyCommand } from './policies/commands/update-policy.command.js';
import { UpsertComputePeerGrantCommand } from './policies/commands/upsert-peer-grant.command.js';
import { GetComputePolicyQuery } from './policies/queries/get-policy.query.js';
import { ListComputePeerGrantsQuery } from './policies/queries/list-peer-grants.query.js';
import { ActivateComputeEmergencyStopCommand } from './protection/commands/activate-emergency-stop.command.js';
import { ClearComputeEmergencyStopCommand } from './protection/commands/clear-emergency-stop.command.js';
import { GetComputeProtectionStatusQuery } from './protection/queries/get-protection-status.query.js';
import { ListComputeProtectionEventsQuery } from './protection/queries/list-protection-events.query.js';
import { CreateComputeReservationCommand } from './reservations/commands/create-reservation.command.js';
import { HandlePeerComputeReservationCommand } from './reservations/commands/handle-peer-reservation.command.js';
import { ReleaseComputeReservationCommand } from './reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from './reservations/commands/renew-reservation.command.js';
import { ListComputeReservationsQuery } from './reservations/queries/list-reservations.query.js';
import { TriggerComputeRebalanceCommand } from './scheduler/commands/trigger-rebalance.command.js';
import { UpdateComputeSchedulerConfigCommand } from './scheduler/commands/update-scheduler-config.command.js';
import { GetComputeCooperationSummaryQuery } from './scheduler/queries/get-cooperation-summary.query.js';
import { GetComputeOverloadStatusQuery } from './scheduler/queries/get-overload-status.query.js';
import { GetComputeSchedulerConfigQuery } from './scheduler/queries/get-scheduler-config.query.js';
import { ComputeNetworkMonitorService } from './scheduler/network-monitor.service.js';
import { ComputeSchedulerService } from './scheduler/scheduler.service.js';
import { ComputePolicyService } from './shared/compute-policy.service.js';
import { ComputeArtifactTransferService } from './workloads/artifact-transfer.service.js';
import { CancelComputeWorkloadCommand } from './workloads/commands/cancel-workload.command.js';
import { SubmitComputeBatchCommand } from './workloads/commands/submit-batch.command.js';
import { SubmitComputeWorkloadCommand } from './workloads/commands/submit-workload.command.js';
import { GetComputeWorkloadQuery } from './workloads/queries/get-workload.query.js';
import { ListComputeBatchesQuery } from './workloads/queries/list-batches.query.js';
import { ListComputeWorkloadsQuery } from './workloads/queries/list-workloads.query.js';
import { ComputeWorkloadOrchestratorService } from './workloads/workload-orchestrator.service.js';
import { ComputeAdapterRegistryService } from './adapters/adapter-registry.service.js';
import { ComputeCapabilityAnalyzer } from './adapters/capability-analyzer.service.js';
import { ComputeLogicalWorkloadService } from './planner/logical-workload.service.js';
import { ComputePerformanceProfilerService } from './profiler/performance-profiler.service.js';
import { LocalLatencyMonitor } from './services/local-latency-monitor.js';
import { ComputeServiceLoadBalancerService } from './services/service-load-balancer.service.js';
import { ComputeServiceReplicationService } from './services/service-replication.service.js';
import { ComputeBenchmarkService } from './benchmarks/benchmark.service.js';
import { ContainerMoveService } from './migration/container-move.service.js';
import { ContainerReceiverService } from './migration/container-receiver.service.js';
import { ComputeWorkloadMigrationService } from './migration/workload-migration.service.js';

@Module({
  imports: [ConnectModule],
  controllers: [CiController, ComputeController, ComputePeerController],
  providers: [
    CiLeasesService, CiQuery, CiRepositoriesQuery, SaveCiCommand,
    LocalLatencyMonitor,
    ComputePolicyService,
    GetLocalInventoryQuery,
    GetComputePolicyQuery,
    UpdateComputePolicyCommand,
    ListComputePeerGrantsQuery,
    UpsertComputePeerGrantCommand,
    GetComputeCapacityQuery,
    GetComputePoolQuery,
    SyncPeerComputeCapacityCommand,
    HandlePeerComputeCapacityCommand,
    ListComputeReservationsQuery,
    CreateComputeReservationCommand,
    RenewComputeReservationCommand,
    ReleaseComputeReservationCommand,
    HandlePeerComputeReservationCommand,
    GetComputeProtectionStatusQuery,
    ListComputeProtectionEventsQuery,
    ActivateComputeEmergencyStopCommand,
    ClearComputeEmergencyStopCommand,
    ListComputeDiagnosticsQuery,
    RunComputeDiagnosticCommand,
    CancelComputeDiagnosticCommand,
    ComputeNetworkMonitorService,
    ComputeArtifactTransferService,
    ComputeSchedulerService,
    ComputeWorkloadOrchestratorService,
    ListComputeWorkloadsQuery,
    GetComputeWorkloadQuery,
    SubmitComputeWorkloadCommand,
    CancelComputeWorkloadCommand,
    ListComputeBatchesQuery,
    SubmitComputeBatchCommand,
    GetComputeSchedulerConfigQuery,
    UpdateComputeSchedulerConfigCommand,
    GetComputeOverloadStatusQuery,
    GetComputeCooperationSummaryQuery,
    TriggerComputeRebalanceCommand,
    ComputeAdapterRegistryService,
    ComputeCapabilityAnalyzer,
    ComputePerformanceProfilerService,
    ComputeLogicalWorkloadService,
    ComputeServiceLoadBalancerService,
    ComputeServiceReplicationService,
    ComputeBenchmarkService,
    ContainerReceiverService,
    ContainerMoveService,
    ComputeWorkloadMigrationService,
  ],
})
export class ComputeModule {}
