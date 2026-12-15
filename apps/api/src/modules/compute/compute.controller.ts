// Author: RAUSHAN KUMAR CHAUDHARY
import { All, Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type {
  ComputeAdapterCatalogItemView,
  ComputeAggregatePoolView,
  ComputeBenchmarkRunView,
  ComputeCapacityAdvertisement,
  ComputeCapacityBreakdown,
  ComputeContributionPolicyView,
  ComputeCooperationSummaryView,
  ComputeDiagnosticRunView,
  ComputeImagePullStatusView,
  ComputeNodeHardwareInventory,
  ComputeOverloadStatusView,
  ComputePeerGrantView,
  ComputePerformanceComparisonView,
  ComputeProtectionEventView,
  ComputeProtectionStatusView,
  ComputeRegisteredServiceView,
  ComputeReservationView,
  ComputeSchedulerConfigView,
  ComputeSchedulingDryRunView,
  ComputeStragglerAlertView,
  ComputeWorkloadBatchView,
  ComputeWorkloadPlanView,
  ComputeWorkloadView,
  ComputeMigrationDryRunView,
  ComputeMigrationView,
} from '@servix/types';
import {
  createComputeReservationSchema,
  emergencyStopComputeSchema,
  logicalWorkloadSpecSchema,
  planComputeMigrationSchema,
  registerComputeServiceSchema,
  renewComputeReservationSchema,
  runComputeBenchmarkSchema,
  runComputeDiagnosticSchema,
  scaleComputeServiceSchema,
  submitComputeBatchSchema,
  submitComputeWorkloadSchema,
  toggleResourceSharingSchema,
  updateComputePolicySchema,
  updateComputeSchedulerConfigSchema,
  updateComputeServiceSchema,
  upsertComputePeerGrantSchema,
  type CreateComputeReservationInput,
  type EmergencyStopComputeInput,
  type LogicalWorkloadSpecInput,
  type PlanComputeMigrationInput,
  type RegisterComputeServiceInput,
  type RenewComputeReservationInput,
  type RunComputeBenchmarkInput,
  type RunComputeDiagnosticInput,
  type ScaleComputeServiceInput,
  type SubmitComputeBatchInput,
  type SubmitComputeWorkloadInput,
  type ToggleResourceSharingInput,
  type UpdateComputePolicyInput,
  type UpdateComputeSchedulerConfigInput,
  type UpdateComputeServiceInput,
  type UpsertComputePeerGrantInput,
} from '@servix/validation';
import { z } from 'zod';
import { currentActor, currentOrgId } from '../../core/context/request-context.js';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { HostAgentClient } from '../../core/host-agent/host-agent.client.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { GetComputeCapacityQuery } from './capacity/queries/get-capacity.query.js';
import { GetComputePoolQuery } from './capacity/queries/get-pool.query.js';
import { CancelComputeDiagnosticCommand } from './diagnostics/commands/cancel-diagnostic.command.js';
import { RunComputeDiagnosticCommand } from './diagnostics/commands/run-diagnostic.command.js';
import { ListComputeDiagnosticsQuery } from './diagnostics/queries/list-diagnostics.query.js';
import { GetLocalInventoryQuery } from './inventory/queries/get-local-inventory.query.js';
import { UpdateComputePolicyCommand } from './policies/commands/update-policy.command.js';
import { UpsertComputePeerGrantCommand } from './policies/commands/upsert-peer-grant.command.js';
import { GetComputePolicyQuery } from './policies/queries/get-policy.query.js';
import { ListComputePeerGrantsQuery } from './policies/queries/list-peer-grants.query.js';
import { ActivateComputeEmergencyStopCommand } from './protection/commands/activate-emergency-stop.command.js';
import { ClearComputeEmergencyStopCommand } from './protection/commands/clear-emergency-stop.command.js';
import { GetComputeProtectionStatusQuery } from './protection/queries/get-protection-status.query.js';
import { ListComputeProtectionEventsQuery } from './protection/queries/list-protection-events.query.js';
import { CreateComputeReservationCommand } from './reservations/commands/create-reservation.command.js';
import { ReleaseComputeReservationCommand } from './reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from './reservations/commands/renew-reservation.command.js';
import { ListComputeReservationsQuery } from './reservations/queries/list-reservations.query.js';
import { TriggerComputeRebalanceCommand } from './scheduler/commands/trigger-rebalance.command.js';
import { UpdateComputeSchedulerConfigCommand } from './scheduler/commands/update-scheduler-config.command.js';
import { GetComputeCooperationSummaryQuery } from './scheduler/queries/get-cooperation-summary.query.js';
import { GetComputeOverloadStatusQuery } from './scheduler/queries/get-overload-status.query.js';
import { GetComputeSchedulerConfigQuery } from './scheduler/queries/get-scheduler-config.query.js';
import { ComputeSchedulerService } from './scheduler/scheduler.service.js';
import { ComputeArtifactTransferService } from './workloads/artifact-transfer.service.js';
import { CancelComputeWorkloadCommand } from './workloads/commands/cancel-workload.command.js';
import { SubmitComputeBatchCommand } from './workloads/commands/submit-batch.command.js';
import { SubmitComputeWorkloadCommand } from './workloads/commands/submit-workload.command.js';
import { GetComputeWorkloadQuery } from './workloads/queries/get-workload.query.js';
import { ListComputeBatchesQuery } from './workloads/queries/list-batches.query.js';
import { ListComputeWorkloadsQuery } from './workloads/queries/list-workloads.query.js';
import { ComputeLogicalWorkloadService } from './planner/logical-workload.service.js';
import { ComputePerformanceProfilerService } from './profiler/performance-profiler.service.js';
import { ComputeServiceReplicationService } from './services/service-replication.service.js';
import { ComputeServiceLoadBalancerService } from './services/service-load-balancer.service.js';
import { ComputeBenchmarkService } from './benchmarks/benchmark.service.js';
import { ComputeWorkloadMigrationService } from './migration/workload-migration.service.js';

const routeServiceRequestSchema = z.object({
  path: z.string().trim().min(1).max(512).default('/health'),
  method: z.enum(['GET', 'POST']).default('GET'),
  body: z.unknown().optional(),
});
type RouteServiceRequestInput = z.infer<typeof routeServiceRequestSchema>;

const uuidParam = z.uuid().meta({ example: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' });
const limitQuery = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });
const workloadsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(100),
  batchId: z.string().uuid().optional(),
  state: z.string().max(40).optional(),
});
const poolQuery = z.object({ refresh: z.enum(['0', '1', 'true', 'false']).optional() });
const sha256Param = z.string().regex(/^[a-f0-9]{64}$/).meta({ example: 'a'.repeat(64) });
const uploadArtifactQuery = z.object({
  sha256: sha256Param,
  totalBytes: z.coerce.number().int().min(1).max(2 * 1024 ** 3),
});

@ApiTags('Servix Compute')
@Controller('compute')
export class ComputeController {
  constructor(
    private readonly localInvQ: GetLocalInventoryQuery,
    private readonly policyQ: GetComputePolicyQuery,
    private readonly updatePolicyCmd: UpdateComputePolicyCommand,
    private readonly listGrantsQ: ListComputePeerGrantsQuery,
    private readonly upsertGrantCmd: UpsertComputePeerGrantCommand,
    private readonly capacityQ: GetComputeCapacityQuery,
    private readonly poolQ: GetComputePoolQuery,
    private readonly listReservationsQ: ListComputeReservationsQuery,
    private readonly createReservationCmd: CreateComputeReservationCommand,
    private readonly renewReservationCmd: RenewComputeReservationCommand,
    private readonly releaseReservationCmd: ReleaseComputeReservationCommand,
    private readonly protectionQ: GetComputeProtectionStatusQuery,
    private readonly protectionEventsQ: ListComputeProtectionEventsQuery,
    private readonly emergencyStopCmd: ActivateComputeEmergencyStopCommand,
    private readonly clearEmergencyStopCmd: ClearComputeEmergencyStopCommand,
    private readonly listDiagnosticsQ: ListComputeDiagnosticsQuery,
    private readonly runDiagnosticCmd: RunComputeDiagnosticCommand,
    private readonly cancelDiagnosticCmd: CancelComputeDiagnosticCommand,
    private readonly listWorkloadsQ: ListComputeWorkloadsQuery,
    private readonly getWorkloadQ: GetComputeWorkloadQuery,
    private readonly submitWorkloadCmd: SubmitComputeWorkloadCommand,
    private readonly cancelWorkloadCmd: CancelComputeWorkloadCommand,
    private readonly listBatchesQ: ListComputeBatchesQuery,
    private readonly submitBatchCmd: SubmitComputeBatchCommand,
    private readonly getSchedulerQ: GetComputeSchedulerConfigQuery,
    private readonly updateSchedulerCmd: UpdateComputeSchedulerConfigCommand,
    private readonly getOverloadQ: GetComputeOverloadStatusQuery,
    private readonly getCooperationQ: GetComputeCooperationSummaryQuery,
    private readonly rebalanceCmd: TriggerComputeRebalanceCommand,
    private readonly schedulerService: ComputeSchedulerService,
    private readonly artifactTransfer: ComputeArtifactTransferService,
    private readonly hostAgent: HostAgentClient,
    private readonly logicalPlanner: ComputeLogicalWorkloadService,
    private readonly profilerService: ComputePerformanceProfilerService,
    private readonly serviceReplication: ComputeServiceReplicationService,
    private readonly serviceLb: ComputeServiceLoadBalancerService,
    private readonly benchmarkService: ComputeBenchmarkService,
    private readonly migrationService: ComputeWorkloadMigrationService,
  ) {}

  @Get('pool')
  @RequirePermission('compute:capacity:read')
  @ApiOperation({ summary: 'Get aggregate infrastructure resource pool and connected nodes' })
  pool(@Query(zod(poolQuery)) query: { refresh?: string }): Promise<ComputeAggregatePoolView> {
    const refreshPeers = query.refresh !== '0' && query.refresh !== 'false';
    return this.poolQ.run({ refreshPeers });
  }

  @Get('inventory')
  @RequirePermission('compute:inventory:read')
  @ApiOperation({ summary: 'Get local node hardware inventory and OS enforcement capabilities' })
  inventory(): Promise<ComputeNodeHardwareInventory> {
    return this.localInvQ.run();
  }

  @Get('capacity')
  @RequirePermission('compute:capacity:read')
  @ApiOperation({ summary: 'Get local node capacity breakdown and advertisement snapshot' })
  capacity(): Promise<ComputeCapacityAdvertisement> {
    return this.capacityQ.run();
  }

  @Get('policy')
  @RequirePermission('compute:policy:read')
  @ApiOperation({ summary: 'Get local resource contribution policy and capacity preview' })
  policy(): Promise<{ policy: ComputeContributionPolicyView; capacity: ComputeCapacityBreakdown }> {
    return this.policyQ.run();
  }

  @Put('policy')
  @RequirePermission('compute:policy:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Update resource contribution policy and apply host cgroup enforcement' })
  updatePolicy(@Body(zod(updateComputePolicySchema)) body: UpdateComputePolicyInput): Promise<ComputeContributionPolicyView> {
    return this.updatePolicyCmd.execute(body);
  }

  @Get('peer-grants')
  @RequirePermission('compute:policy:read')
  @ApiOperation({ summary: 'List explicit peer contribution authorizations' })
  listPeerGrants(): Promise<ComputePeerGrantView[]> {
    return this.listGrantsQ.run();
  }

  @Put('peer-grants/:peerId')
  @RequirePermission('compute:policy:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Grant, update, or revoke Compute contribution access for a connected peer' })
  upsertPeerGrant(
    @Param('peerId', zod(uuidParam)) peerId: string,
    @Body(zod(upsertComputePeerGrantSchema)) body: UpsertComputePeerGrantInput,
  ): Promise<ComputePeerGrantView> {
    return this.upsertGrantCmd.execute(peerId, body);
  }

  @Get('reservations')
  @RequirePermission('compute:reservations:read')
  @ApiOperation({ summary: 'List resource reservations and active workload allocations' })
  listReservations(@Query(zod(limitQuery)) query: { limit: number }): Promise<ComputeReservationView[]> {
    return this.listReservationsQ.run(query.limit);
  }

  @Post('reservations')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'Create an atomic resource reservation for bounded diagnostic verification' })
  createReservation(@Body(zod(createComputeReservationSchema)) body: CreateComputeReservationInput): Promise<ComputeReservationView> {
    return this.createReservationCmd.execute({ input: body });
  }

  @Post('reservations/:id/renew')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'Renew an active resource reservation lease' })
  renewReservation(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(renewComputeReservationSchema)) body: RenewComputeReservationInput,
  ): Promise<ComputeReservationView> {
    return this.renewReservationCmd.execute(id, body);
  }

  @Post('reservations/:id/release')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'Release a resource reservation and reconcile associated cleanup' })
  releaseReservation(@Param('id', zod(uuidParam)) id: string): Promise<ComputeReservationView> {
    return this.releaseReservationCmd.execute(id);
  }

  @Get('protection')
  @RequirePermission('compute:protection:read')
  @ApiOperation({ summary: 'Get local production protection state, pressure metrics, and recent events' })
  protection(): Promise<ComputeProtectionStatusView> {
    return this.protectionQ.run();
  }

  @Get('protection/events')
  @RequirePermission('compute:protection:read')
  @ApiOperation({ summary: 'List production protection and resource reclamation events' })
  protectionEvents(@Query(zod(limitQuery)) query: { limit: number }): Promise<ComputeProtectionEventView[]> {
    return this.protectionEventsQ.run(query.limit);
  }

  @Post('emergency-stop')
  @HttpCode(200)
  @RequirePermission('compute:emergency:stop')
  @ApiOperation({ summary: 'Immediately stop Compute contribution and terminate active shared diagnostics' })
  emergencyStop(
    @Body(zod(emergencyStopComputeSchema)) body: EmergencyStopComputeInput,
  ): Promise<{ policy: ComputeContributionPolicyView; terminatedCount: number }> {
    return this.emergencyStopCmd.execute(body);
  }

  @Post('emergency-stop/clear')
  @HttpCode(200)
  @RequirePermission('compute:protection:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Clear an active Compute emergency stop after administrator verification' })
  clearEmergencyStop(): Promise<ComputeContributionPolicyView> {
    return this.clearEmergencyStopCmd.execute();
  }

  @Get('diagnostics')
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'List bounded resource enforcement diagnostic runs' })
  listDiagnostics(@Query(zod(limitQuery)) query: { limit: number }): Promise<ComputeDiagnosticRunView[]> {
    return this.listDiagnosticsQ.run(query.limit);
  }

  @Post('diagnostics/run')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @RequireStepUp()
  @ApiOperation({ summary: 'Run a predefined bounded diagnostic test to verify Linux resource enforcement' })
  runDiagnostic(@Body(zod(runComputeDiagnosticSchema)) body: RunComputeDiagnosticInput): Promise<ComputeDiagnosticRunView> {
    return this.runDiagnosticCmd.execute(body);
  }

  @Post('diagnostics/:id/cancel')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'Cancel an active diagnostic test and verify cleanup' })
  cancelDiagnostic(@Param('id', zod(uuidParam)) id: string): Promise<ComputeDiagnosticRunView> {
    return this.cancelDiagnosticCmd.execute(id);
  }

  @Get('workloads')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'List general-purpose cooperative workloads' })
  listWorkloads(@Query(zod(workloadsQuery)) q: { limit: number; batchId?: string; state?: string }): Promise<ComputeWorkloadView[]> {
    return this.listWorkloadsQ.run(q);
  }

  @Post('workloads')
  @HttpCode(200)
  @RequirePermission('compute:workloads:submit')
  @ApiOperation({ summary: 'Submit a general-purpose isolated workload for local or cooperative execution' })
  submitWorkload(@Body(zod(submitComputeWorkloadSchema)) body: SubmitComputeWorkloadInput): Promise<ComputeWorkloadView> {
    return this.submitWorkloadCmd.execute(body);
  }

  @Get('workloads/:id')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'Inspect workload status, attempts, logs and verified output manifest' })
  getWorkload(@Param('id', zod(uuidParam)) id: string): Promise<ComputeWorkloadView> {
    return this.getWorkloadQ.run(id);
  }

  @Post('workloads/:id/cancel')
  @HttpCode(200)
  @RequirePermission('compute:workloads:cancel')
  @ApiOperation({ summary: 'Cancel a queued or running workload cleanly' })
  cancelWorkload(@Param('id', zod(uuidParam)) id: string): Promise<ComputeWorkloadView> {
    return this.cancelWorkloadCmd.execute(id);
  }

  @Get('batches')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'List batch workload executions' })
  listBatches(@Query(zod(limitQuery)) q: { limit: number }): Promise<ComputeWorkloadBatchView[]> {
    return this.listBatchesQ.run(q.limit);
  }

  @Post('batches')
  @HttpCode(200)
  @RequirePermission('compute:workloads:submit')
  @ApiOperation({ summary: 'Submit a batch of independent computational tasks' })
  submitBatch(@Body(zod(submitComputeBatchSchema)) body: SubmitComputeBatchInput) {
    return this.submitBatchCmd.execute(body);
  }

  @Get('scheduler')
  @RequirePermission('compute:assistance:monitor')
  @ApiOperation({ summary: 'Get cooperative scheduler configuration' })
  getScheduler(): Promise<ComputeSchedulerConfigView> {
    return this.getSchedulerQ.run();
  }

  @Put('scheduler')
  @RequirePermission('compute:scheduler:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Update cooperative scheduling mode, overload thresholds, and assistance permissions' })
  updateScheduler(@Body(zod(updateComputeSchedulerConfigSchema)) body: UpdateComputeSchedulerConfigInput): Promise<ComputeSchedulerConfigView> {
    return this.updateSchedulerCmd.execute(body);
  }

  @Get('overload')
  @RequirePermission('compute:assistance:monitor')
  @ApiOperation({ summary: 'Evaluate and return current local overload detection state' })
  getOverload(): Promise<ComputeOverloadStatusView> {
    return this.getOverloadQ.run();
  }

  @Get('cooperation')
  @RequirePermission('compute:assistance:monitor')
  @ApiOperation({ summary: 'Get bilateral peer assistance sessions, overload state, and placement decisions' })
  getCooperation(): Promise<ComputeCooperationSummaryView> {
    return this.getCooperationQ.run();
  }

  @Post('scheduler/rebalance')
  @HttpCode(200)
  @RequirePermission('compute:scheduler:manage')
  @ApiOperation({ summary: 'Trigger cooperative scheduling evaluation and queue rebalance' })
  rebalance() {
    return this.rebalanceCmd.execute();
  }

  @Put('sharing')
  @RequirePermission('compute:scheduler:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Enable or disable the Resource Sharing master switch across incoming and outgoing Compute operations' })
  toggleSharing(@Body(zod(toggleResourceSharingSchema)) body: ToggleResourceSharingInput): Promise<ComputeSchedulerConfigView> {
    return this.schedulerService.toggleResourceSharing(currentOrgId(), body);
  }

  @Post('scheduler/dry-run')
  @HttpCode(200)
  @RequirePermission('compute:assistance:monitor')
  @ApiOperation({ summary: 'Evaluate network-aware distribution decision without reserving resources or starting execution' })
  dryRunScheduler(@Body(zod(submitComputeWorkloadSchema)) body: SubmitComputeWorkloadInput): Promise<ComputeSchedulingDryRunView> {
    return this.schedulerService.dryRunSchedule(currentOrgId(), body);
  }

  @Put('workloads/artifacts/upload')
  @RequirePermission('compute:workloads:submit')
  @ApiOperation({ summary: 'Stream a large SHA-256 verified input artifact into the local Compute artifact store' })
  uploadInputArtifact(
    @Query(zod(uploadArtifactQuery)) q: { sha256: string; totalBytes: number },
    @Req() req: Request,
  ) {
    return this.artifactTransfer.stageClientInputToLocalCache(q.sha256, q.totalBytes, req);
  }

  @Get('images/pulls')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'List active and recent Docker image preparations and cache pulls on this node' })
  getImagePulls(): Promise<{ pulls: ComputeImagePullStatusView[] }> {
    return this.hostAgent
      .get<{ pulls: ComputeImagePullStatusView[] }>('/v1/compute/images/pulls')
      .catch(() => ({ pulls: [] }));
  }

  @Get('workloads/:id/artifacts/:sha256/download')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'Stream a verified input or output artifact file directly from host-agent or peer CAS' })
  @ApiOkResponse({ description: 'Verified artifact binary stream', content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } })
  downloadArtifact(
    @Param('id', zod(uuidParam)) id: string,
    @Param('sha256', zod(sha256Param)) sha256: string,
    @Res() res: Response,
  ): Promise<void> {
    return this.artifactTransfer.downloadArtifactToClient(currentOrgId(), id, sha256, res);
  }

  @Get('adapters')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'List registered general-purpose Phase 5 compute workload adapters and supported operations' })
  listAdapters(): ComputeAdapterCatalogItemView[] {
    return this.logicalPlanner.listAdapters();
  }

  @Post('plans/dry-run')
  @HttpCode(200)
  @RequirePermission('compute:assistance:monitor')
  @ApiOperation({ summary: 'Preview capability analysis, whole-workload plan comparison, and adaptive partitions without reserving resources' })
  dryRunPlan(@Body(zod(logicalWorkloadSpecSchema)) body: LogicalWorkloadSpecInput): Promise<ComputeWorkloadPlanView> {
    return this.logicalPlanner.dryRunPlan(currentOrgId(), body);
  }

  @Get('plans')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'List intelligent logical workload plans, partitions, DAG stages, and aggregations' })
  listPlans(@Query(zod(limitQuery)) q: { limit: number }): Promise<ComputeWorkloadPlanView[]> {
    return this.logicalPlanner.listPlans(currentOrgId(), q.limit);
  }

  @Post('plans')
  @HttpCode(200)
  @RequirePermission('compute:plans:manage')
  @ApiOperation({ summary: 'Submit a logical workload for capability inspection, adaptive partitioning, cooperative execution, and verified result aggregation' })
  submitPlan(@Body(zod(logicalWorkloadSpecSchema)) body: LogicalWorkloadSpecInput): Promise<ComputeWorkloadPlanView> {
    return this.logicalPlanner.submitLogicalWorkload(currentOrgId(), currentActor().id ?? 'system', body);
  }

  @Get('plans/:id')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'Inspect a specific logical workload plan, its partitions, task graph stages, and aggregations' })
  getPlan(@Param('id', zod(uuidParam)) id: string): Promise<ComputeWorkloadPlanView> {
    return this.logicalPlanner.getPlan(currentOrgId(), id);
  }

  @Post('plans/:id/replan')
  @HttpCode(200)
  @RequirePermission('compute:plans:manage')
  @ApiOperation({ summary: 'Re-evaluate pending unstarted partitions under current network and peer pressure conditions' })
  replanPending(@Param('id', zod(uuidParam)) id: string): Promise<{ reassignedCount: number; reason: string }> {
    return this.logicalPlanner.replanPendingPartitions(currentOrgId(), id);
  }

  @Post('plans/:id/cancel')
  @HttpCode(200)
  @RequirePermission('compute:plans:manage')
  @ApiOperation({ summary: 'Cancel an active logical workload plan and its pending or running partitions' })
  cancelPlan(@Param('id', zod(uuidParam)) id: string): Promise<ComputeWorkloadPlanView> {
    return this.logicalPlanner.cancelPlan(currentOrgId(), id);
  }

  @Get('comparison')
  @RequirePermission('compute:assistance:monitor')
  @ApiOperation({ summary: 'Get measured local vs distributed performance comparisons, historical profiles, stragglers, and overhead breakdowns' })
  comparison(): Promise<ComputePerformanceComparisonView> {
    return this.logicalPlanner.getComparisonSummary(currentOrgId());
  }

  @Post('benchmarks/run')
  @HttpCode(200)
  @RequirePermission('compute:plans:manage')
  @ApiOperation({ summary: 'Execute a controlled identical-workload comparison benchmark (local-only vs distributed)' })
  runBenchmark(@Body(zod(runComputeBenchmarkSchema)) body: RunComputeBenchmarkInput): Promise<ComputeBenchmarkRunView> {
    return this.benchmarkService.runControlledBenchmark(currentOrgId(), currentActor().id ?? 'system', body);
  }

  @Get('stragglers')
  @RequirePermission('compute:assistance:monitor')
  @ApiOperation({ summary: 'Detect and inspect active slow-progressing straggler partitions' })
  stragglers(): Promise<ComputeStragglerAlertView[]> {
    return this.profilerService.detectStragglers(currentOrgId());
  }

  @Get('services')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'List registered stateless replicable services, active replicas, and routing tables' })
  listServices(): Promise<ComputeRegisteredServiceView[]> {
    return this.serviceReplication.listServices(currentOrgId());
  }

  @Post('services')
  @HttpCode(200)
  @RequirePermission('compute:services:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Register an explicitly stateless replicable service for opt-in cooperative load balancing' })
  registerService(@Body(zod(registerComputeServiceSchema)) body: RegisterComputeServiceInput): Promise<ComputeRegisteredServiceView> {
    return this.serviceReplication.registerService(currentOrgId(), currentActor().id ?? 'system', body);
  }

  @Get('services/:id')
  @RequirePermission('compute:workloads:read')
  @ApiOperation({ summary: 'Inspect a registered replicable service, replica health, and HAProxy/Servix L7 routing state' })
  getService(@Param('id', zod(uuidParam)) id: string): Promise<ComputeRegisteredServiceView> {
    return this.serviceReplication.getService(currentOrgId(), id);
  }

  @Put('services/:id')
  @RequirePermission('compute:services:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Update scaling policy, routing strategy, or enabled state for a replicable service' })
  updateService(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(updateComputeServiceSchema)) body: UpdateComputeServiceInput,
  ): Promise<ComputeRegisteredServiceView> {
    return this.serviceReplication.updateService(currentOrgId(), id, body);
  }

  @Post('services/:id/scale')
  @HttpCode(200)
  @RequirePermission('compute:services:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Evaluate demand and scale local or authorized remote service replicas with graceful draining' })
  scaleService(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(scaleComputeServiceSchema)) body: ScaleComputeServiceInput,
  ): Promise<ComputeRegisteredServiceView> {
    return this.serviceReplication.evaluateAndScale(currentOrgId(), id, body);
  }

  @Post('services/:id/route-test')
  @HttpCode(200)
  @RequirePermission('compute:services:route')
  @ApiOperation({ summary: 'Route a health-aware load-balanced HTTP request to an eligible local or remote replica' })
  routeService(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(routeServiceRequestSchema)) body: RouteServiceRequestInput,
  ): Promise<{ routedReplicaId: string; installationId: string; isLocal: boolean; statusCode: number; latencyMs: number; body: Record<string, unknown> | string | null }> {
    return this.serviceLb.routeHttpRequest(currentOrgId(), id, body);
  }

  @All('services/:id/ingress')
  @RequirePermission('compute:services:route')
  @ApiOperation({ summary: 'Real authenticated L7 HTTP ingress proxy (root path) to healthy local and remote service replicas' })
  @ApiOkResponse({ description: 'Proxied HTTP response from selected service replica', schema: { type: 'object', additionalProperties: true } })
  ingressService(
    @Param('id', zod(uuidParam)) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    return this.handleIngressRequest(id, req, res);
  }

  @All('services/:id/ingress/*path')
  @RequirePermission('compute:services:route')
  @ApiOperation({ summary: 'Real authenticated L7 HTTP ingress proxy (subpath) to healthy local and remote service replicas' })
  @ApiOkResponse({ description: 'Proxied HTTP response from selected service replica', schema: { type: 'object', additionalProperties: true } })
  ingressServiceSubpath(
    @Param('id', zod(uuidParam)) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    return this.handleIngressRequest(id, req, res);
  }

  private async handleIngressRequest(id: string, req: Request, res: Response): Promise<void> {
    const marker = `/services/${id}/ingress`;
    const rawUrl = req.originalUrl ?? req.url ?? '/';
    const idx = rawUrl.indexOf(marker);
    const subPath = idx >= 0 ? rawUrl.slice(idx + marker.length) || '/' : '/';
    const cleanSub = subPath.startsWith('/') ? subPath : `/${subPath}`;
    const result = await this.serviceLb.routeHttpRequest(currentOrgId(), id, {
      path: cleanSub,
      method: req.method,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
      headers: req.headers,
    });
    res.setHeader('x-servix-replica-id', result.routedReplicaId);
    res.setHeader('x-servix-installation-id', result.installationId);
    res.setHeader('x-servix-latency-ms', String(result.latencyMs));
    res.status(result.statusCode);
    if (result.body == null) {
      res.end();
    } else if (typeof result.body === 'string') {
      res.send(result.body);
    } else {
      res.json(result.body);
    }
  }

  @Post('migrations/dry-run')
  @HttpCode(200)
  @RequirePermission('compute:migrations:read')
  @ApiOperation({ summary: 'Evaluate destination compatibility, checkpoint/KVM prerequisites, and transfer cost for migration' })
  dryRunMigration(@Body(zod(planComputeMigrationSchema)) body: PlanComputeMigrationInput): Promise<ComputeMigrationDryRunView> {
    return this.migrationService.dryRunMigration(currentOrgId(), body);
  }

  @Get('migrations')
  @RequirePermission('compute:migrations:read')
  @ApiOperation({ summary: 'List workload, service, container, and KVM VM relocation records' })
  listMigrations(@Query(zod(limitQuery)) q: { limit: number }): Promise<ComputeMigrationView[]> {
    return this.migrationService.listMigrations(currentOrgId(), q.limit);
  }

  @Post('migrations')
  @HttpCode(200)
  @RequirePermission('compute:migrations:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Relocate a compatible restartable workload or stateless service to an authorized cooperative peer' })
  executeMigration(@Body(zod(planComputeMigrationSchema)) body: PlanComputeMigrationInput): Promise<ComputeMigrationView> {
    return this.migrationService.executeMigration(currentOrgId(), currentActor().id ?? 'system', body);
  }

  @Get('migrations/:id')
  @RequirePermission('compute:migrations:read')
  @ApiOperation({ summary: 'Inspect detailed state and compatibility report for a Compute migration' })
  getMigration(@Param('id', zod(uuidParam)) id: string): Promise<ComputeMigrationView> {
    return this.migrationService.getMigration(currentOrgId(), id);
  }

  @Post('migrations/:id/cancel')
  @HttpCode(200)
  @RequirePermission('compute:migrations:manage')
  @ApiOperation({ summary: 'Cancel an active workload migration before switching source' })
  cancelMigration(@Param('id', zod(uuidParam)) id: string): Promise<ComputeMigrationView> {
    return this.migrationService.cancelMigration(currentOrgId(), id);
  }
}
