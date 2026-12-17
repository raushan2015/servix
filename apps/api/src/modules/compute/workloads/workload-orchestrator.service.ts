// Author: RAUSHAN KUMAR CHAUDHARY
import { canConsumeRemote } from '../scheduler/shared/remote-consumption.js';
import { randomUUID } from 'node:crypto';
import { HttpException, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { ComputeWorkload, Prisma } from '@servix/database';
import type {
  ComputeCleanupStatus,
  ComputeWorkloadOutputArtifactView,
  ComputeWorkloadState,
  ComputeWorkloadView,
} from '@servix/types';
import type {
  PeerStealRequestInput,
  PeerSubmitWorkloadInput,
  SubmitComputeBatchInput,
  SubmitComputeWorkloadInput,
} from '@servix/validation';
import { ENV, type Env } from '../../../config/env.js';
import { Inject } from '@nestjs/common';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { badRequest, conflict, notFound, problem } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import type { AuthenticatedPeerContext } from '../../connect/shared/peer-auth.guard.js';
import { PeerClientService } from '../../connect/shared/peer-client.service.js';
import { CreateComputeReservationCommand } from '../reservations/commands/create-reservation.command.js';
import { ReleaseComputeReservationCommand } from '../reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from '../reservations/commands/renew-reservation.command.js';
import { lockReservation } from '../reservations/reservation-access.js';
import { SyncPeerComputeCapacityCommand } from '../peer/commands/sync-peer-capacity.command.js';
import { ComputeNetworkMonitorService } from '../scheduler/network-monitor.service.js';
import { localWorkloadLimit } from '../shared/compute-calculator.js';
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';
import { mapWorkload } from '../shared/compute-phase4-mapper.js';
import { ComputePolicyService } from '../shared/compute-policy.service.js';
import { outputFailure } from './shared/result-validation.js';
import { ComputeArtifactTransferService } from './artifact-transfer.service.js';
import {
  assertValidWorkloadTransition,
  canRetryAfterUnknownOutcome,
  isRemoteExecutionEligible,
  isWorkloadRetrySafe,
  validateWorkloadDefinition,
} from './shared/workload-validator.js';

interface SubmissionOptions {
  batchId?: string | null;
  deferDispatch?: boolean;
  migrationId?: string;
  parentPlanId?: string | null;
  partitionId?: string | null;
  adapterId?: string | null;
  adapterVersion?: string | null;
  operation?: string | null;
  isPartition?: boolean;
  partitionOrder?: number | null;
}

interface PeerExecutionStatus {
  prepDurationMs: number;
  workloadId: string;
  originAttemptId: string;
  reservationId: string;
  executionInstallationId: string;
  cleanupStatus: ComputeCleanupStatus;
  state: ComputeWorkloadState;
  exitCode: number | null;
  logsTail: string | null;
  outputManifest: ComputeWorkloadOutputArtifactView[];
  failureReason: string | null;
}

interface HostCollectResultsResponse {
  files: Array<{ relativePath: string; sha256: string; sizeBytes: number; dataBase64?: string; storageRef?: string }>;
}

const TERMINAL_STATES = new Set<ComputeWorkloadState>(['completed', 'failed', 'cancelled', 'preempted']);

@Injectable()
export class ComputeWorkloadOrchestratorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('ServixComputeWorkloads');
  private ticking = false;
  private readonly detachedAttempts = new Map<string, number>();
  private loopTimer?: NodeJS.Timeout;
  private balanceTail?: Promise<unknown>;
  private unknownCursor?: string;
  private queueSkip = 0;
  private localCapacityRetryAt = 0;
  private stealing = false;
  private readonly inFlightExecutions = new Set<string>();
  private readonly peerBackoffUntil = new Map<string, number>();
  private readonly stealCooldownUntil = new Map<string, number>();
  private readonly planLifecycleHooks: Array<(orgId: string, workloadId: string) => Promise<void>> = [];
  private readonly periodicTickHooks: Array<(orgId: string) => Promise<void>> = [];

  registerPlanLifecycleHook(fn: (orgId: string, workloadId: string) => Promise<void>): void {
    this.planLifecycleHooks.push(fn);
  }

  registerPeriodicTickHook(fn: (orgId: string) => Promise<void>): void {
    this.periodicTickHooks.push(fn);
  }

  private notifyPlanHooks(orgId: string, workloadId: string): void {
    for (const fn of this.planLifecycleHooks) {
      void fn(orgId, workloadId).catch((e) => this.log.warn(`Plan lifecycle hook error for ${workloadId}: ${String(e)}`));
    }
  }

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly policyService: ComputePolicyService,
    private readonly scheduler: ComputeSchedulerService,
    private readonly syncPeer: SyncPeerComputeCapacityCommand,
    private readonly networkMonitor: ComputeNetworkMonitorService,
    private readonly artifactTransfer: ComputeArtifactTransferService,
    private readonly createReservation: CreateComputeReservationCommand,
    private readonly renewReservation: RenewComputeReservationCommand,
    private readonly releaseReservation: ReleaseComputeReservationCommand,
    private readonly hostAgent: HostAgentClient,
    private readonly peerClient: PeerClientService,
    private readonly secrets: SecretBox,
    private readonly bus: DomainEventBus,
  ) {}

  onApplicationBootstrap() {
    const forceLoop = process.env.SERVIX_COMPUTE_AUTONOMOUS_LOOP === 'true';
    if (this.env.NODE_ENV === 'test' && !forceLoop) return;
    void this.reconcileWorkloadsOnStartup().catch((e) => this.log.warn(`Startup workload reconciliation skipped: ${String(e)}`));
    const rawInterval = Number(process.env.SERVIX_COMPUTE_LOOP_MS ?? 3_000);
    const intervalMs = Number.isFinite(rawInterval) ? Math.min(30_000, Math.max(250, rawInterval)) : 3_000;
    this.loopTimer = setInterval(() => {
      if (this.ticking) return;
      this.ticking = true;
      void this.autonomousTick().catch((err) => this.log.warn(String(err))).finally(() => { this.ticking = false; });
    }, intervalMs);
    this.loopTimer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.loopTimer);
  }

  private async autonomousTick(): Promise<void> {
    const identity = await this.identityService.getHostIdentity();
    if (!identity) return;
    const orgId = identity.organizationId;
    for (const id of this.detachedAttempts.keys()) {
      const attempt = await this.prisma.computeExecutionAttempt.findFirst({
        where: { id, organizationId: orgId, fenced: false }, include: { workload: true },
      });
      if (!attempt || attempt.workload.activeAttemptId !== id || TERMINAL_STATES.has(attempt.workload.state as ComputeWorkloadState)) {
        this.detachedAttempts.delete(id);
        continue;
      }
      await this.reconcileDetachedLocalAttempt(orgId, attempt.workload, attempt).catch((err) => this.log.warn(String(err)));
    }
    await this.scheduler.reconcileSharing(await this.scheduler.ensureConfig(orgId))
      .catch((err) => this.log.warn(`Sharing sync pending: ${String(err)}`));
    await this.rebalance(orgId, { trigger: 'overload', refreshPeers: true });
    await this.attemptWorkStealing(orgId);
    for (const fn of this.periodicTickHooks) {
      await fn(orgId).catch((e) => this.log.warn(`Autonomous tick hook error: ${String(e)}`));
    }
  }

  async reconcileWorkloadsOnStartup(): Promise<void> {
    const identity = await this.identityService.getHostIdentity();
    if (!identity) return;
    const orgId = identity.organizationId;

    // No attempt means no dispatch intent has been committed. Never execute inbound work as self.
    await this.prisma.computeWorkload.updateMany({
      where: { organizationId: orgId, activeAttemptId: null, hopCount: 0, state: { in: ['scheduling', 'reserving', 'preparing'] } },
      data: { state: 'queued', executionInstallationId: null, claimVersion: { increment: 1 } },
    });
    const interrupted = await this.prisma.computeWorkload.findMany({
      where: { organizationId: orgId, activeAttemptId: null, hopCount: 1, state: 'preparing' },
    });
    for (const inbound of interrupted) {
      if (inbound.remoteReservationId) await this.releaseReservation.executeInternal(inbound.remoteReservationId, orgId).catch(() => undefined);
      await this.prisma.computeWorkload.updateMany({
        where: { id: inbound.id, state: 'preparing', activeAttemptId: null, claimVersion: inbound.claimVersion },
        data: { state: 'failed', completedAt: new Date(), failureReason: 'Interrupted before destination launch' },
      });
    }

    const danglingAttempts = await this.prisma.computeExecutionAttempt.findMany({
      where: {
        organizationId: orgId,
        state: { in: ['preparing', 'transferring', 'running', 'collecting_results'] },
      },
      include: { workload: true },
    });

    for (const attempt of danglingAttempts) {
      if (attempt.fenced || attempt.workload.activeAttemptId !== attempt.id || TERMINAL_STATES.has(attempt.workload.state as ComputeWorkloadState)) continue;
      if (attempt.executionInstallationId === identity.installationId) {
        // Local execution interrupted by API restart: reconcile with host-agent reservation status
        const resv = attempt.reservationId
          ? await this.prisma.computeReservation.findUnique({ where: { id: attempt.reservationId }, include: { allocation: true } })
          : null;
        if (attempt.state === 'collecting_results' && attempt.exitCode === 0 && attempt.allocationId && attempt.reservationId) {
          const pending = (attempt.outputManifest as { pending?: ComputeWorkloadOutputArtifactView[] } | null)?.pending;
          if (Array.isArray(pending)) {
            await this.settleLocalResults(orgId, attempt.workload, attempt.id, attempt.reservationId, attempt.allocationId,
              pending, attempt.logs ?? '', identity.installationId, resv?.allocation);
            continue;
          }
        }
        const stillLive = resv?.allocation && ['preparing', 'running', 'reconciling'].includes(resv.allocation.state);
        if (!stillLive) {
          await this.handleAttemptInterruption(orgId, attempt.workload, 'Host execution interrupted by restart', { attemptId: attempt.id });
        } else {
          this.detachedAttempts.set(attempt.id, 0);
          await this.reconcileDetachedLocalAttempt(orgId, attempt.workload, {
            id: attempt.id,
            allocationId: attempt.allocationId,
            reservationId: attempt.reservationId,
          }).catch(() => undefined);
        }
      } else {
        // Remote execution: mark uncertain and attempt reconciliation with destination peer
        await this.prisma.computeExecutionAttempt.update({
          where: { id: attempt.id },
          data: { outcomeCertainty: 'unknown', state: 'outcome_unknown', fenced: true },
        });
        await this.prisma.computeWorkload.updateMany({
          where: { id: attempt.workloadId, activeAttemptId: attempt.id, state: { not: 'cancel_requested' } },
          data: { state: 'outcome_unknown', failureReason: 'Origin API restarted while remote execution was active' },
        });
      }
    }
  }

  private prepareSubmission(
    orgId: string, ownerUserId: string, installationId: string,
    input: SubmitComputeWorkloadInput, idempotencyKey: string, opts?: SubmissionOptions,
  ) {
    const workloadId = randomUUID();
    const sealedEnv = input.env && Object.keys(input.env).length > 0 ? this.secrets.seal(JSON.stringify(input.env)) : null;
    const secretNames = Object.keys(input.env ?? {});
    const targetHint = input.targetInstallationId ?? null;

    const row = {
      id: workloadId,
      organizationId: orgId,
      originInstallationId: installationId,
      executionInstallationId: targetHint,
      batchId: opts?.batchId ?? null,
      parentPlanId: opts?.parentPlanId ?? null,
      partitionId: opts?.partitionId ?? null,
      adapterId: opts?.adapterId ?? null,
      adapterVersion: opts?.adapterVersion ?? null,
      operation: opts?.operation ?? null,
      isPartition: opts?.isPartition ?? false,
      partitionOrder: opts?.partitionOrder ?? null,
      ownerUserId,
      idempotencyKey,
      name: input.name,
      category: input.category,
      runtime: input.runtime,
      image: input.image,
      imageDigest: input.imageDigest,
      command: input.command,
      arguments: JSON.parse(JSON.stringify(input.arguments)),
      envVarsEncrypted: sealedEnv,
      inputArtifacts: JSON.parse(JSON.stringify(input.inputArtifacts)),
      outputDeclarations: JSON.parse(JSON.stringify(input.outputDeclarations)),
      cpuMillicores: input.cpuMillicores,
      memoryBytes: BigInt(input.memoryBytes),
      storageBytes: BigInt(input.storageBytes),
      diskReadBps: input.diskReadBps == null ? null : BigInt(input.diskReadBps),
      diskWriteBps: input.diskWriteBps == null ? null : BigInt(input.diskWriteBps),
      pidsLimit: input.pidsLimit,
      gpuCount: input.gpuCount ?? 0,
      gpuMemoryBytes: BigInt(input.gpuMemoryBytes ?? 0),
      gpuVendor: input.gpuVendor ?? null,
      requiredArch: input.requiredArch ?? null,
      maxDurationSec: input.maxDurationSec,
      priority: input.priority,
      capabilities: input.capabilities,
      distributionStrategy: input.distributionStrategy,
      networkAccess: input.networkAccess,
      allowedDestinations: input.allowedDestinations,
      maxRetries: input.maxRetries,
      state: 'queued',
      workStealEligible: input.workStealEligible,
      hopCount: 0,
      allowForwarding: false,
      sideEffects: input.sideEffects,
      idempotent: input.idempotent,
      duplicateExecutionTolerant: input.duplicateExecutionTolerant,
      stateOwnership: input.stateOwnership,
      checkpointSupport: input.checkpointSupport,
      preemptionBehavior: input.preemptionBehavior,
      dataLocality: input.dataLocality,
      secretNames,
      queuedAt: new Date(),
    };
    const dependencies = [...new Set(input.dependencyIds)].map(dependsOnWorkloadId => ({
      organizationId: orgId, workloadId, dependsOnWorkloadId,
    }));
    const artifacts = input.inputArtifacts.map(a => ({
      organizationId: orgId, workloadId, direction: 'input', relativePath: a.relativePath,
      sha256: a.sha256, sizeBytes: BigInt(a.dataBase64 ? Buffer.byteLength(a.dataBase64, 'base64') : (a.sizeBytes ?? 0)),
      format: a.format ?? 'file', transferMode: a.transferMode ?? 'inline',
      transferStatus: a.dataBase64 ? 'complete' : 'pending',
    }));
    const event = {
      organizationId: orgId, workloadId, eventType: 'submitted', previousState: null,
      nextState: 'queued', actorInstallationId: installationId,
      detail: `Workload "${row.name}" queued (${row.category}, ${row.cpuMillicores}m CPU, ${Math.round(input.memoryBytes / 1048576)} MiB)`,
    };
    return { row, dependencies, artifacts, event };
  }

  async submitWorkload(
    orgId: string,
    ownerUserId: string,
    input: SubmitComputeWorkloadInput,
    opts?: SubmissionOptions,
  ): Promise<ComputeWorkloadView> {
    validateWorkloadDefinition(input);
    const identity = await this.identityService.ensureIdentity(orgId);
    const idempotencyKey = input.idempotencyKey ?? `wl-${randomUUID()}`;

    const existing = await this.prisma.computeWorkload.findUnique({
      where: {
        organizationId_originInstallationId_idempotencyKey: {
          organizationId: orgId,
          originInstallationId: identity.installationId,
          idempotencyKey,
        },
      },
      include: { attempts: true, dependencies: { select: { dependsOnWorkloadId: true } } },
    });
    if (existing) {
      if (opts?.parentPlanId && (existing.parentPlanId !== opts.parentPlanId || existing.partitionId !== opts.partitionId)) {
        throw conflict('PARTITION_CONFLICT', 'Workload belongs to a different plan or partition');
      }
      if (opts?.migrationId) throw conflict('MIGRATION_CONFLICT', 'Replacement workload already exists');
      return mapWorkload(existing);
    }

    if (input.dependencyIds.length > 0) {
      const deps = await this.prisma.computeWorkload.findMany({
        where: { organizationId: orgId, id: { in: input.dependencyIds } },
        select: { id: true },
      });
      if (deps.length !== new Set(input.dependencyIds).size) {
        throw badRequest('UNKNOWN_DEPENDENCY', 'One or more referenced dependency workloads do not exist');
      }
    }

    // A new random ID can only depend on existing rows. No existing edge can
    // point back to it, so this does not need to load the organization's graph.
    const submission = this.prepareSubmission(orgId, ownerUserId, identity.installationId, input, idempotencyKey, opts);
    const targetHint = input.targetInstallationId ?? null;
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.computeWorkload.create({
        data: submission.row,
        include: { attempts: true, dependencies: { select: { dependsOnWorkloadId: true } } },
      });

      // Serialize publication against cancellation and sibling failures. A queued
      // workload must never be visible without its partition pointing back to it.
      if (opts?.parentPlanId && opts.partitionId) {
        await tx.computeWorkloadPlan.update({
          where: { id: opts.parentPlanId, organizationId: orgId, state: 'running' },
          data: { updatedAt: new Date() },
        });
        await tx.computeWorkloadPartition.update({
          where: {
            planId_partitionId: { planId: opts.parentPlanId, partitionId: opts.partitionId },
            organizationId: orgId, state: 'planned', childWorkloadId: null,
          },
          data: { childWorkloadId: row.id, state: 'dispatched' },
        });
      }

      // Publish the replacement and its owner in one commit. Cancellation or
      // a stale migration must abort the insert before any scheduler can see it.
      if (opts?.migrationId) {
        await tx.computeMigration.update({
          where: { id: opts.migrationId, organizationId: orgId, state: 'transferring', newWorkloadId: null },
          data: { state: 'verifying_destination', newWorkloadId: row.id },
        });
      }

      if (submission.dependencies.length) await tx.computeWorkloadDependency.createMany({ data: submission.dependencies });
      if (submission.artifacts.length) await tx.computeArtifact.createMany({ data: submission.artifacts });
      await tx.computeWorkloadEvent.create({ data: submission.event });
      return row;
    });

    this.bus.emit('compute.workload_submitted', {
      orgId,
      actor: currentActor(),
      workloadId: created.id,
      name: created.name,
      category: created.category,
      runtime: created.runtime,
    });

    if (!opts?.deferDispatch) {
      void this.rebalance(orgId, { trigger: targetHint ? 'manual' : 'submission', targetWorkloadId: created.id, targetHint }).catch(() => undefined);
    }
    return mapWorkload(created);
  }

  async submitBatch(orgId: string, ownerUserId: string, input: SubmitComputeBatchInput) {
    const identity = await this.identityService.ensureIdentity(orgId);
    const batchId = randomUUID();
    const keys = new Set<string>();
    const external = new Set<string>();
    for (const [index, task] of input.tasks.entries()) {
      validateWorkloadDefinition(task);
      const key = task.idempotencyKey ?? `batch-${batchId}-${index}`;
      if (keys.has(key)) throw conflict('BATCH_TASK_CONFLICT', 'Batch task keys must be distinct');
      keys.add(key);
      for (const id of task.dependencyIds) external.add(id);
    }
    if (external.size) {
      const found = await this.prisma.computeWorkload.count({ where: { organizationId: orgId, id: { in: [...external] } } });
      if (found !== external.size) throw badRequest('UNKNOWN_DEPENDENCY', 'One or more referenced dependency workloads do not exist');
    }
    const submissions = [...keys].map((key, i) =>
      this.prepareSubmission(orgId, ownerUserId, identity.installationId, input.tasks[i]!, key, { batchId }));
    const dependencies = submissions.flatMap(s => s.dependencies);
    if (input.preserveOrder) {
      for (let i = 1; i < submissions.length; i++) {
        dependencies.push({ organizationId: orgId, workloadId: submissions[i]!.row.id, dependsOnWorkloadId: submissions[i - 1]!.row.id });
      }
    }
    const artifacts = submissions.flatMap(s => s.artifacts);
    // Publish the complete batch, dependencies and events together. A duplicate
    // key from an earlier submission must never import somebody else's task.
    const batch = await this.prisma.$transaction(async tx => {
      const created = await tx.computeWorkloadBatch.create({
        data: {
          id: batchId, organizationId: orgId, originInstallationId: identity.installationId,
          ownerUserId, name: input.name, category: input.category, totalTasks: submissions.length,
          preserveOrder: input.preserveOrder, status: 'queued',
        },
      });
      const rows = await tx.computeWorkload.createMany({ data: submissions.map(s => s.row), skipDuplicates: true });
      if (rows.count !== submissions.length) throw conflict('BATCH_TASK_CONFLICT', 'A task key has already been used');
      if (dependencies.length) await tx.computeWorkloadDependency.createMany({ data: dependencies });
      if (artifacts.length) await tx.computeArtifact.createMany({ data: artifacts });
      await tx.computeWorkloadEvent.createMany({ data: submissions.map(s => s.event) });
      return created;
    });
    for (const { row } of submissions) {
      this.bus.emit('compute.workload_submitted', {
        orgId, actor: currentActor(), workloadId: row.id, name: row.name, category: row.category, runtime: row.runtime,
      });
    }
    this.bus.emit('compute.batch_submitted', {
      orgId,
      actor: currentActor(),
      batchId: batch.id,
      name: batch.name,
      totalTasks: batch.totalTasks,
    });

    void this.rebalance(orgId, { trigger: 'submission', refreshPeers: true, maxDispatch: Math.max(50, submissions.length) }).catch(() => undefined);
    return { batchId: batch.id, workloadIds: submissions.map(s => s.row.id), totalTasks: submissions.length };
  }

  private async recordDeferral(job: ComputeWorkload, data: Prisma.ComputeSchedulingDecisionUncheckedCreateInput) {
    // A concurrent claim or retry invalidates a deferral from an earlier queue snapshot.
    await this.prisma.$transaction(async (tx) => {
      const queued = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM compute_workload WHERE id = ${job.id} AND "organizationId" = ${job.organizationId}
          AND state = 'queued' AND "claimVersion" = ${job.claimVersion} FOR UPDATE
      `;
      if (queued.length) await tx.computeSchedulingDecision.create({ data });
    });
  }

  /**
   * Evaluate queue, dependencies, overload status, and assign eligible queued workloads
   * to either local execution or authorized cooperative peers.
   */
  async rebalance(
    orgId: string,
    opts?: {
      trigger?: 'submission' | 'overload' | 'work_steal' | 'retry' | 'manual';
      targetWorkloadId?: string;
      targetHint?: string | null;
      refreshPeers?: boolean;
      maxDispatch?: number;
    },
  ): Promise<{ dispatchedLocal: number; dispatchedRemote: number; deferred: number }> {
    if (this.balanceTail && !opts?.targetWorkloadId) {
      return { dispatchedLocal: 0, dispatchedRemote: 0, deferred: 0 };
    }
    const previous = this.balanceTail ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(async () => {
      const identity = await this.identityService.ensureIdentity(orgId);
      if (!opts?.targetWorkloadId) await this.resolveRemoteUnknownWorkloads(orgId).catch(() => undefined);
      const dispatchLimit = opts?.maxDispatch ?? 16;
      const candidates = await this.prisma.computeWorkload.findMany({
        where: {
          organizationId: orgId,
          originInstallationId: identity.installationId,
          hopCount: 0,
          state: { in: ['queued', 'retrying'] },
          OR: [
            { dependencies: { every: { dependsOnWorkload: { state: 'completed' } } } },
            { dependencies: { some: { dependsOnWorkload: { state: { in: ['failed', 'cancelled', 'preempted'] } } } } },
          ],
          ...(opts?.targetWorkloadId ? { id: opts.targetWorkloadId } : {}),
        },
        include: {
          dependencies: { include: { dependsOnWorkload: { select: { id: true, state: true } } } },
        },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: opts?.targetWorkloadId ? 0 : this.queueSkip,
        take: dispatchLimit,
      });

      if (!candidates.length) {
        if (!opts?.targetWorkloadId) this.queueSkip = 0;
        return { dispatchedLocal: 0, dispatchedRemote: 0, deferred: 0 };
      }
      const overload = await this.scheduler.evaluateOverload(orgId);
      const cfg = await this.scheduler.ensureConfig(orgId);

      let dispatchedLocal = 0;
      let dispatchedRemote = 0;
      let deferred = 0;

      // Bound concurrent local execution slots cleanly so queue pressure can accumulate accurately for overload & stealing
      const maxLocalActive = localWorkloadLimit();
      const activeRows = await this.prisma.computeWorkload.findMany({
        where: {
          organizationId: orgId,
          originInstallationId: identity.installationId,
          state: { in: ['scheduling', 'reserving', 'transferring', 'preparing', 'running', 'collecting_results'] },
        },
        select: { executionInstallationId: true, cpuMillicores: true, memoryBytes: true },
      });
      const inFlightByInstall = new Map<string, { count: number; cpu: number; mem: number }>();
      let localActiveNow = 0;
      for (const r of activeRows) {
        if (!r.executionInstallationId) continue;
        if (r.executionInstallationId === identity.installationId) localActiveNow++;
        const cur = inFlightByInstall.get(r.executionInstallationId) ?? { count: 0, cpu: 0, mem: 0 };
        cur.count += 1;
        cur.cpu += r.cpuMillicores;
        cur.mem += Number(r.memoryBytes);
        inFlightByInstall.set(r.executionInstallationId, cur);
      }
      const nowMs = Date.now();
      for (const [instId, until] of this.peerBackoffUntil.entries()) {
        if (until <= nowMs) {
          this.peerBackoffUntil.delete(instId);
          continue;
        }
        const cur = inFlightByInstall.get(instId) ?? { count: 0, cpu: 0, mem: 0 };
        cur.count = Math.max(cur.count, 1000);
        inFlightByInstall.set(instId, cur);
      }

      const stalePeerSnapCount = candidates.length > 0
        ? await this.prisma.computeCapacitySnapshot.count({
            where: { organizationId: orgId, isLocal: false, expiresAt: { lte: new Date() } },
          })
        : 0;
      const shouldRefreshPeers = opts?.refreshPeers === true || stalePeerSnapCount > 0;

      const snapshot = await this.scheduler.placementSnapshot({ orgId, overload, refreshPeers: shouldRefreshPeers });
      for (let i = 0; i < candidates.length; i++) {
        const wl = candidates[i]!;
        if (wl.state === 'retrying') {
          const queued = await this.prisma.computeWorkload.updateMany({ where: { id: wl.id, state: 'retrying' }, data: { state: 'queued' } });
          if (!queued.count) continue;
        }

        // Check prerequisite DAG edges
        const failedDep = wl.dependencies.find((d) => ['failed', 'cancelled', 'preempted'].includes(d.dependsOnWorkload.state));
        if (failedDep) {
          await this.prisma.computeWorkload.updateMany({
            where: { id: wl.id, state: 'queued' },
            data: { state: 'failed', failureReason: `Prerequisite ${failedDep.dependsOnWorkload.id} did not complete`, completedAt: new Date() },
          });
          await this.refreshBatchSummary(orgId, wl.batchId);
          continue;
        }
        const pendingDep = wl.dependencies.some((d) => d.dependsOnWorkload.state !== 'completed');
        if (pendingDep) {
          deferred++;
          continue;
        }

        const view = mapWorkload(wl);
        const targetId = opts?.targetHint ?? wl.executionInstallationId;
        const effectiveTrigger =
          targetId ? (wl.isPartition ? 'plan' : 'manual') : (opts?.trigger ?? (overload.state === 'overloaded' ? 'overload' : 'submission'));
        const placement = await this.scheduler.selectDestination({
          orgId,
          workload: view,
          targetInstallationId: targetId,
          trigger: effectiveTrigger,
          snapshot,
          inFlightByInstall,
        });

        if (!placement.selected) {
          await this.recordDeferral(wl, placement.decisionData);
          deferred++;
          continue;
        }

        if (placement.selected.isLocal) {
          if (localActiveNow >= maxLocalActive || Date.now() < this.localCapacityRetryAt) {
            deferred++;
            continue;
          }
          const claimed = await this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${wl.id} FOR UPDATE`;
            const fresh = await tx.computeWorkload.findUnique({ where: { id: wl.id } });
            if (!fresh || fresh.state !== 'queued' || fresh.claimVersion !== wl.claimVersion) return false;
            assertValidWorkloadTransition(fresh.state as ComputeWorkloadState, 'preparing');
            await tx.computeWorkload.update({
              where: { id: wl.id },
              data: {
                state: 'preparing',
                executionInstallationId: identity.installationId,
                claimVersion: { increment: 1 },
                startedAt: fresh.startedAt ?? new Date(),
              },
            });
            await tx.computeSchedulingDecision.create({ data: placement.decisionData });
            return true;
          });
          if (!claimed) continue;
          localActiveNow++;
          dispatchedLocal++;
          const cur = inFlightByInstall.get(identity.installationId) ?? { count: 0, cpu: 0, mem: 0 };
          cur.count += 1;
          cur.cpu += wl.cpuMillicores;
          cur.mem += Number(wl.memoryBytes);
          inFlightByInstall.set(identity.installationId, cur);
          void this.executeLocalAttempt(orgId, wl.id).catch((e) => this.log.error(`Local execution error for ${wl.id}: ${String(e)}`));
        } else {
          if (!cfg.resourceSharingEnabled || cfg.mode === 'disabled') {
            deferred++;
            continue;
          }
          const peerId = placement.selected.peerId;
          if (!peerId) {
            deferred++;
            continue;
          }
          const targetId = placement.selected.installationId;
          const claimed = await this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT id FROM compute_scheduler_config WHERE "organizationId" = ${orgId} FOR UPDATE`;
            const liveCfg = await tx.computeSchedulerConfig.findUnique({ where: { organizationId: orgId } });
            if (!liveCfg?.resourceSharingEnabled || liveCfg.mode === 'disabled') return false;
            await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${wl.id} FOR UPDATE`;
            const fresh = await tx.computeWorkload.findUnique({ where: { id: wl.id } });
            if (!fresh || fresh.state !== 'queued' || fresh.claimVersion !== wl.claimVersion) return false;
            assertValidWorkloadTransition(fresh.state as ComputeWorkloadState, 'scheduling');
            await tx.computeWorkload.update({
              where: { id: wl.id },
              data: {
                state: 'scheduling',
                executionInstallationId: targetId,
                configRevisionAtClaim: liveCfg.configRevision,
                claimVersion: { increment: 1 },
              },
            });
            await tx.computeSchedulingDecision.create({ data: placement.decisionData });
            return true;
          });
          if (!claimed) continue;
          dispatchedRemote++;
          const cur = inFlightByInstall.get(targetId) ?? { count: 0, cpu: 0, mem: 0 };
          cur.count += 1;
          cur.cpu += wl.cpuMillicores;
          cur.mem += Number(wl.memoryBytes);
          inFlightByInstall.set(targetId, cur);
          void this.executeRemoteAttempt(orgId, wl.id, peerId).catch((e) => this.log.error(`Remote execution error for ${wl.id}: ${String(e)}`));
        }
      }

      if (!opts?.targetWorkloadId) {
        this.queueSkip = candidates.length === dispatchLimit && deferred === dispatchLimit ? this.queueSkip + dispatchLimit : 0;
      }
      return { dispatchedLocal, dispatchedRemote, deferred };
    });
    this.balanceTail = run;
    try {
      return await run;
    } finally {
      if (this.balanceTail === run) this.balanceTail = undefined;
    }
  }

  /** Execute an isolated local workload via destination reservation + host-agent DockerWorkloadDriver. */
  async executeLocalAttempt(
    orgId: string,
    workloadId: string,
    opts?: { existingReservationId?: string; peerOriginInstallationId?: string; peerAttemptId?: string },
  ): Promise<void> {
    if (this.inFlightExecutions.has(workloadId)) return;
    const identity = await this.identityService.ensureIdentity(orgId);
    if (this.inFlightExecutions.has(workloadId)) return;
    this.inFlightExecutions.add(workloadId);
    let localClaim: number | undefined;
    let reservationId: string | undefined = opts?.existingReservationId;
    let allocationId: string | undefined;
    let attemptId: string | undefined;

    try {
      const wl = await this.prisma.computeWorkload.findUnique({ where: { id: workloadId } });
      if (!wl || wl.organizationId !== orgId || wl.activeAttemptId || !['preparing', 'cancel_requested'].includes(wl.state)) return;
      if (wl.hopCount === 1 && (!opts?.peerAttemptId || wl.remoteAttemptId !== opts.peerAttemptId ||
          wl.remoteReservationId !== reservationId || wl.remoteOriginPeerInstallationId !== opts.peerOriginInstallationId)) return;
      if (wl.state === 'cancel_requested') {
        if (reservationId) {
          await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => undefined);
        }
        await this.markFinalWorkloadState(orgId, wl.id, undefined, 'cancelled', 'Cancelled prior to execution');
        return;
      }

      const isSelf = wl.hopCount === 0 && !opts?.existingReservationId;
      if (!reservationId) {
        if (isSelf) localClaim = wl.claimVersion;
        const existingSnap = await this.prisma.computeCapacitySnapshot.findUnique({
          where: { organizationId_installationId: { organizationId: orgId, installationId: identity.installationId } },
          select: { expiresAt: true },
        });
        if (!existingSnap || existingSnap.expiresAt.getTime() <= Date.now()) {
          await this.policyService.refreshLocalSnapshot(orgId).catch(() => undefined);
        }
        const resv = await this.createReservation.execute({
          orgId,
          requestingInstallationId: identity.installationId,
          selfOrigin: isSelf,
          input: {
            idempotencyKey: `wl-${wl.id}-${randomUUID().slice(0, 12)}`,
            workloadCategory: wl.category,
            runtime: wl.runtime as 'docker' | 'restricted_host' | 'kvm_libvirt',
            cpuMillicores: wl.cpuMillicores,
            memoryBytes: Number(wl.memoryBytes),
            storageBytes: Number(wl.storageBytes),
            diskReadBps: wl.diskReadBps == null ? null : Number(wl.diskReadBps),
            diskWriteBps: wl.diskWriteBps == null ? null : Number(wl.diskWriteBps),
            pidsLimit: wl.pidsLimit,
            gpuCount: wl.gpuCount,
            gpuMemoryBytes: Number(wl.gpuMemoryBytes),
            leaseSeconds: Math.min(600, Math.max(45, wl.maxDurationSec + 30)),
          },
        });
        if (resv.state === 'rejected') {
          await this.handleAttemptInterruption(orgId, wl, `Reservation rejected: ${resv.rejectionReason ?? 'policy'}`);
          return;
        }
        reservationId = resv.id;
      }

      const policy = await this.policyService.ensureLocalPolicy(orgId);
      if (policy.emergencyStopActive) {
        await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => undefined);
        await this.handleAttemptInterruption(orgId, wl, 'Emergency stop active on host');
        return;
      }

      const attemptNumber = (await this.prisma.computeExecutionAttempt.count({ where: { workloadId: wl.id } })) + 1;
      const setup = await this.prisma.$transaction(async (tx) => {
        const reservation = await lockReservation(tx, reservationId!, orgId);
        if (!reservation || reservation.state !== 'accepted' || reservation.allocation || reservation.expiresAt <= new Date() ||
            reservation.runtime !== wl.runtime || reservation.workloadCategory !== wl.category ||
            reservation.requestingInstallationId !== (opts?.peerOriginInstallationId ?? identity.installationId)) {
          throw conflict('RESERVATION_NOT_READY', 'Reservation cannot launch this workload');
        }
        const alloc = await tx.computeAllocation.create({
          data: {
            organizationId: orgId,
            reservationId: reservationId!,
            executionIdentity: opts?.peerAttemptId,
            installationId: identity.installationId,
            runtime: wl.runtime,
            workloadCategory: wl.category,
            state: 'preparing',
            cleanupStatus: 'pending',
          },
        });
        await tx.computeReservation.update({
          where: { id: reservationId! },
          data: { state: 'active' },
        });
        const attempt = await tx.computeExecutionAttempt.create({
          data: {
            organizationId: orgId,
            workloadId: wl.id,
            attemptNumber,
            executionInstallationId: identity.installationId,
            reservationId: reservationId!,
            allocationId: alloc.id,
            state: 'preparing',
            startedAt: new Date(),
          },
        });
        await tx.computeWorkload.update({
          where: { id: wl.id, state: 'preparing', claimVersion: wl.claimVersion },
          data: { activeAttemptId: attempt.id },
        });
        return { alloc, attempt, expiresAt: reservation.expiresAt };
      });
      allocationId = setup.alloc.id;
      attemptId = setup.attempt.id;

      let env: Record<string, string> | undefined;
      if (wl.envVarsEncrypted) {
        try {
          env = JSON.parse(this.secrets.open(wl.envVarsEncrypted)) as Record<string, string>;
        } catch {
          throw new Error('Failed to decrypt workload environment variables');
        }
      }

      const inputs = (Array.isArray(wl.inputArtifacts) ? wl.inputArtifacts : []) as Array<{
        relativePath: string;
        sha256: string;
        dataBase64?: string;
        format?: 'file' | 'tar';
        transferMode?: 'inline' | 'stream' | 'cached';
      }>;


      let expectedConfigRevision: number | undefined;
      if (!isSelf) {
        const curSched = await this.scheduler.ensureConfig(orgId);
        if (!curSched.resourceSharingEnabled) {
          await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => undefined);
          await this.handleAttemptInterruption(orgId, wl, 'Resource sharing disabled before runtime preparation', {
            attemptId,
            preempted: true,
          });
          return;
        }
        expectedConfigRevision = curSched.configRevision;
      }
      const prepStartedMs = Date.now();
      await this.hostAgent.post('/v1/compute/workloads/prepare', {
        allocationId,
        reservationId,
        leaseExpiresAt: setup.expiresAt.getTime(),
        leaseSeq: 1,
        ...(expectedConfigRevision != null ? { expectedConfigRevision } : {}),
        runtime: wl.runtime,
        image: wl.image,
        imageDigest: wl.imageDigest,
        command: wl.command,
        arguments: Array.isArray(wl.arguments) ? wl.arguments : [],
        env,
        networkAccess: wl.networkAccess,
        selfOrigin: isSelf,
        cpuMillicores: wl.cpuMillicores,
        memoryBytes: Number(wl.memoryBytes),
        maxStorageBytes: Number(wl.storageBytes),
        diskReadBps: wl.diskReadBps == null ? null : Number(wl.diskReadBps),
        diskWriteBps: wl.diskWriteBps == null ? null : Number(wl.diskWriteBps),
        pidsLimit: wl.pidsLimit,
        maxDurationSec: wl.maxDurationSec,
        maxLogBytes: 65_536,
        inputs: inputs.map((a) => ({
          relativePath: a.relativePath,
          sha256: a.sha256,
          dataBase64: a.dataBase64,
          format: a.format ?? 'file',
          transferMode: a.transferMode ?? 'inline',
        })),
      });
      const prepMs = Math.max(1, Date.now() - prepStartedMs);

      // Final pre-start check: abort cleanly if cancelled or sharing disabled while staging inputs
      const preStart = await this.prisma.computeWorkload.findUnique({ where: { id: wl.id } });
      if (!preStart || preStart.activeAttemptId !== attemptId || preStart.state !== 'preparing') {
        await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => undefined);
        await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'cancelled', 'Cancelled prior to container start');
        return;
      }
      if (!isSelf) {
        const startCfg = await this.scheduler.ensureConfig(orgId);
        if (!startCfg.resourceSharingEnabled || (expectedConfigRevision != null && startCfg.configRevision !== expectedConfigRevision)) {
          await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => undefined);
          await this.handleAttemptInterruption(orgId, wl, 'Resource sharing disabled prior to execution startup', {
            attemptId,
            preempted: true,
          });
          return;
        }
      }

      const startLease = await this.prisma.computeReservation.findFirst({
        where: { id: reservationId, organizationId: orgId, state: 'active', expiresAt: { gt: new Date() } },
      });
      if (!startLease) throw conflict('LEASE_LOST', 'Reservation expired or was revoked during preparation');
      await this.hostAgent.post('/v1/compute/workloads/start', { allocationId });
      await this.prisma.computeAllocation.update({ where: { id: allocationId }, data: { state: 'running' } });
      await this.prisma.computeExecutionAttempt.update({ where: { id: attemptId }, data: { state: 'running' } });
      await this.prisma.computeWorkload.updateMany({
        where: { id: wl.id, activeAttemptId: attemptId, state: 'preparing' },
        data: { state: 'running', executionInstallationId: identity.installationId, startedAt: wl.startedAt ?? new Date(), prepDurationMs: prepMs },
      });

      // Monitor container execution until exit or preemption/cancel
      let exitCode: number | null = null;
      let interruptedReason: string | null = null;
      const maxWaitMs = (wl.maxDurationSec + 15) * 1000;
      const startTime = Date.now();
      let lastRenewMs = Date.now();

      while (Date.now() - startTime < maxWaitMs) {
        const cur = await this.prisma.computeWorkload.findUnique({ where: { id: wl.id }, select: { state: true } });
        if (!cur || cur.state === 'cancel_requested') {
          interruptedReason = 'Cancelled by administrator';
          await this.hostAgent.post('/v1/compute/workloads/cancel', { allocationId }).catch(() => undefined);
          break;
        }

        if (isSelf && Date.now() - lastRenewMs > 20_000) {
          lastRenewMs = Date.now();
          await this.renewReservation.executeInternal(reservationId, orgId, { leaseSeconds: 120 })
            .catch((err) => this.log.warn(`Lease renewal pending for ${workloadId}: ${String(err)}`));
        }

        try {
          const status = await this.readAllocationStatus(allocationId);
          if (status.state === 'exited') {
            exitCode = status.exitCode ?? null;
            break;
          }
          if (status.state === 'reconciling') {
            interruptedReason = 'Preempted or reclaimed by local host protection';
            break;
          }
        } catch {
          interruptedReason = 'Unable to verify workload status after retry';
          break;
        }
        await new Promise((r) => setTimeout(r, 200));
      }

      const { logs } = await this.hostAgent
        .get<{ logs: string }>(`/v1/compute/workloads/logs?allocationId=${encodeURIComponent(allocationId)}&tail=200`)
        .catch(() => ({ logs: '' }));

      let outputFiles: ComputeWorkloadOutputArtifactView[] = [];
      let collectionFailed = false;
      if (!interruptedReason && exitCode === 0) {
        await this.prisma.computeWorkload.updateMany({ where: { id: wl.id, activeAttemptId: attemptId, state: 'running' }, data: { state: 'collecting_results' } });
        const collected = await this.hostAgent
          .post<HostCollectResultsResponse>('/v1/compute/workloads/collect-results', {
            allocationId,
            includeContent: true,
            maxBytes: wl.isPartition ? 512 * 1024 : 64 * 1024,
          })
          .catch(() => {
            collectionFailed = true;
            return { files: [] };
          });
        outputFiles = collected.files;
      }

      if (!interruptedReason && exitCode === 0 && !collectionFailed && !outputFailure(wl.outputDeclarations, outputFiles, wl.storageBytes)) {
        await this.storeLocalResults(orgId, wl, attemptId, reservationId, allocationId, outputFiles, logs, identity.installationId);
        return;
      }
      const rel = await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => null);
      const cleanupStatus = (rel?.allocation?.cleanupStatus as ComputeCleanupStatus | undefined) ?? 'partial';

      const failure = collectionFailed ? 'Failed to collect workload outputs'
        : cleanupStatus !== 'verified' ? 'Allocation cleanup is unconfirmed'
        : outputFailure(wl.outputDeclarations, outputFiles, wl.storageBytes);

      if (interruptedReason) {
        const protection = await this.policyService.ensureLocalPolicy(orgId);
        const isCancel = interruptedReason.startsWith('Cancelled');
        if (isCancel) {
          await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'cancelled', interruptedReason, { cleanupStatus, logs });
        } else {
          const reason = protection.emergencyStopActive ? 'Emergency stop reclaimed host resources' : interruptedReason;
          await this.handleAttemptInterruption(orgId, wl, reason, { attemptId, preempted: true, cleanupStatus, logs });
        }
      } else if (exitCode !== 0) {
        await this.handleAttemptInterruption(orgId, wl, `Container exited with code ${exitCode ?? 'unknown'}`, { attemptId, exitCode, cleanupStatus, logs });
      } else if (failure) {
        await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'failed', failure, { cleanupStatus, logs });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Only an explicit capacity refusal before reservation can be deferred safely.
      if (localClaim != null && !reservationId && err instanceof HttpException) {
        const refusal = err.getResponse() as { code?: string; message?: string };
        if (refusal.code === 'RESERVATION_CONTENTION' ||
            (refusal.code === 'RESERVATION_REJECTED' && (refusal.message === 'MAX_WORKLOADS_REACHED' || refusal.message === 'LOCAL_CAPACITY_BUSY'))) {
          this.localCapacityRetryAt = Date.now() + 1500;
          await this.prisma.computeWorkload.updateMany({
            where: { id: workloadId, organizationId: orgId, state: 'preparing', activeAttemptId: null, claimVersion: localClaim },
            data: { state: 'queued', executionInstallationId: null, startedAt: null, failureReason: message },
          });
          return;
        }
      }
      const release = reservationId ? await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => null) : null;
      const wl = await this.prisma.computeWorkload.findUnique({ where: { id: workloadId } });
      if (wl && (localClaim == null || wl.claimVersion === localClaim) &&
          (!opts?.peerAttemptId || wl.remoteAttemptId === opts.peerAttemptId) && !TERMINAL_STATES.has(wl.state as ComputeWorkloadState)) {
        const pol = await this.policyService.ensureLocalPolicy(orgId).catch(() => null);
        const wasPreempted = Boolean(pol?.emergencyStopActive) || /emergency stop|protection/i.test(message);
        await this.handleAttemptInterruption(orgId, wl, message, { attemptId, preempted: wasPreempted, cleanupStatus: release?.allocation?.cleanupStatus ?? 'partial' });
      }
    } finally {
      this.inFlightExecutions.delete(workloadId);
    }
  }

  /** Offload and supervise execution on an authorized cooperative peer using sealed Connect transport. */
  async executeRemoteAttempt(orgId: string, workloadId: string, peerId: string): Promise<void> {
    if (this.inFlightExecutions.has(workloadId)) return;
    const identity = await this.identityService.ensureIdentity(orgId);
    if (this.inFlightExecutions.has(workloadId)) return;
    this.inFlightExecutions.add(workloadId);
    let attemptId: string | undefined;
    let reservationId: string | undefined;
    let submittedToRemote = false;
    let claimVersion: number | undefined;

    try {
      const [wl, peer, schedCfg] = await Promise.all([
        this.prisma.computeWorkload.findUnique({ where: { id: workloadId } }),
        this.prisma.connectPeer.findUnique({ where: { id: peerId } }),
        this.scheduler.ensureConfig(orgId),
      ]);
      if (!wl || wl.state !== 'scheduling') return;
      claimVersion = wl.claimVersion;
      if (!peer || peer.trustStatus !== 'trusted') {
        await this.handleAttemptInterruption(orgId, wl, 'Selected peer is unavailable');
        return;
      }
      if (
        !schedCfg.resourceSharingEnabled ||
        (wl.configRevisionAtClaim != null && wl.configRevisionAtClaim !== schedCfg.configRevision)
      ) {
        await this.prisma.computeWorkload.updateMany({
          where: { id: wl.id, state: 'scheduling', claimVersion },
          data: { state: 'queued', executionInstallationId: null, activeAttemptId: null },
        });
        return;
      }

      const resvRes = await this.peerClient.callTrustedPeer<{ id: string; state: string; rejectionReason?: string | null }>({
        identity,
        peer,
        method: 'POST',
        path: '/api/v1/connect/peer/compute/reservations',
        body: {
          idempotencyKey: `wl-${wl.id}-${randomUUID().slice(0, 12)}`,
          workloadCategory: wl.category,
          runtime: wl.runtime,
          cpuMillicores: wl.cpuMillicores,
          memoryBytes: Number(wl.memoryBytes),
          storageBytes: Number(wl.storageBytes),
          diskReadBps: wl.diskReadBps == null ? null : Number(wl.diskReadBps),
          diskWriteBps: wl.diskWriteBps == null ? null : Number(wl.diskWriteBps),
          pidsLimit: wl.pidsLimit,
          gpuCount: wl.gpuCount,
          gpuMemoryBytes: Number(wl.gpuMemoryBytes),
          leaseSeconds: Math.min(600, Math.max(45, wl.maxDurationSec + 30)),
        },
        timeoutMs: 8_000,
      });

      if (!resvRes.data || resvRes.data.state !== 'accepted') {
        await this.prisma.computeWorkload.updateMany({
          where: { id: wl.id, state: 'scheduling', claimVersion },
          data: { state: 'queued', executionInstallationId: null, activeAttemptId: null },
        });
        this.log.warn(
          `Peer ${peer.displayName} rejected reservation for workload ${wl.id}: ${resvRes.data?.rejectionReason ?? 'policy'}`,
        );
        await this.prisma.computeWorkloadEvent.create({
          data: {
            organizationId: orgId,
            workloadId: wl.id,
            eventType: 'reservation_rejected',
            previousState: 'scheduling',
            nextState: 'queued',
            actorInstallationId: identity.installationId,
            detail: `Peer ${peer.displayName} rejected reservation (${resvRes.data?.rejectionReason ?? 'policy'}); re-queued`,
          },
        });
        return;
      }

      reservationId = resvRes.data.id;
      const attemptNumber = (await this.prisma.computeExecutionAttempt.count({ where: { workloadId: wl.id } })) + 1;
      const attempt = await this.prisma.computeExecutionAttempt.create({
        data: {
          organizationId: orgId,
          workloadId: wl.id,
          attemptNumber,
          executionInstallationId: peer.peerInstallationId,
          peerId: peer.id,
          reservationId,
          state: 'transferring',
          startedAt: new Date(),
        },
      });
      attemptId = attempt.id;

      const transfer = await this.prisma.computeWorkload.updateMany({
        where: { id: wl.id, state: 'scheduling', claimVersion },
        data: { state: 'transferring', activeAttemptId: attemptId },
      });
      if (!transfer.count) throw new Error('Dispatch superseded before transfer');

      let env: Record<string, string> | undefined;
      if (wl.envVarsEncrypted) {
        env = JSON.parse(this.secrets.open(wl.envVarsEncrypted)) as Record<string, string>;
      }

      const cfgBeforeTransfer = await this.scheduler.ensureConfig(orgId);
      if (!cfgBeforeTransfer.resourceSharingEnabled || (wl.configRevisionAtClaim != null && wl.configRevisionAtClaim !== cfgBeforeTransfer.configRevision)) {
        await this.peerClient.callTrustedPeer({
          identity,
          peer,
          method: 'POST',
          path: `/api/v1/connect/peer/compute/reservations/${reservationId}/release`,
          body: {},
          timeoutMs: 6_000,
        }).catch(() => undefined);
        await this.prisma.computeExecutionAttempt.update({ where: { id: attemptId }, data: { state: 'cancelled', failureReason: 'Sharing disabled prior to transfer', endedAt: new Date() } }).catch(() => undefined);
        await this.prisma.computeWorkload.updateMany({
          where: { id: wl.id, activeAttemptId: attemptId, state: 'transferring' },
          data: { state: 'queued', executionInstallationId: null, activeAttemptId: null },
        });
        await this.prisma.computeWorkload.updateMany({
          where: { id: wl.id, activeAttemptId: attemptId, state: 'cancel_requested' },
          data: { state: 'cancelled', completedAt: new Date() },
        });
        return;
      }

      const rawInputs = (Array.isArray(wl.inputArtifacts) ? wl.inputArtifacts : []) as PeerSubmitWorkloadInput['spec']['inputArtifacts'];
      const staged = await this.artifactTransfer.stageInputsOnPeer({
        orgId,
        workloadId: wl.id,
        identity,
        peer,
        reservationId,
        inputs: rawInputs,
      });

      const cfgBeforeSubmit = await this.scheduler.ensureConfig(orgId);
      if (!cfgBeforeSubmit.resourceSharingEnabled || (wl.configRevisionAtClaim != null && wl.configRevisionAtClaim !== cfgBeforeSubmit.configRevision)) {
        await this.peerClient.callTrustedPeer({
          identity,
          peer,
          method: 'POST',
          path: `/api/v1/connect/peer/compute/reservations/${reservationId}/release`,
          body: {},
          timeoutMs: 6_000,
        }).catch(() => undefined);
        await this.prisma.computeExecutionAttempt.update({ where: { id: attemptId }, data: { state: 'cancelled', failureReason: 'Sharing disabled prior to peer submission', endedAt: new Date() } }).catch(() => undefined);
        await this.prisma.computeWorkload.updateMany({
          where: { id: wl.id, activeAttemptId: attemptId, state: 'transferring' },
          data: { state: 'queued', executionInstallationId: null, activeAttemptId: null },
        });
        await this.prisma.computeWorkload.updateMany({
          where: { id: wl.id, activeAttemptId: attemptId, state: 'cancel_requested' },
          data: { state: 'cancelled', completedAt: new Date() },
        });
        return;
      }

      // Persist dispatch intent before sending. A missing reply cannot establish non-execution.
      const intent = await this.prisma.computeWorkload.updateMany({
        where: { id: wl.id, activeAttemptId: attemptId, claimVersion, state: 'transferring' },
        data: { state: 'preparing' },
      });
      if (!intent.count) throw new Error('Dispatch cancelled or superseded during staging');
      const submitStarted = performance.now();
      submittedToRemote = true;
      const admission = await this.peerClient.callTrustedPeer<{ workloadId: string; accepted: boolean; reason?: string }>({
        identity,
        peer,
        method: 'POST',
        path: '/api/v1/connect/peer/compute/workloads',
        body: {
          workloadId: wl.id,
          attemptId,
          attemptNumber,
          reservationId,
          originInstallationId: identity.installationId,
          hopCount: 1,
          spec: {
            idempotencyKey: `${wl.idempotencyKey}-att-${attemptNumber}`,
            name: wl.name,
            category: wl.category as PeerSubmitWorkloadInput['spec']['category'],
            runtime: wl.runtime as PeerSubmitWorkloadInput['spec']['runtime'],
            image: wl.image,
            imageDigest: wl.imageDigest,
            command: wl.command,
            arguments: (Array.isArray(wl.arguments) ? wl.arguments : []) as string[],
            env,
            secretNames: wl.secretNames,
            inputArtifacts: staged.inputs.map((a) => ({
              ...a,
              format: a.format ?? ('file' as const),
              transferMode: a.transferMode ?? ('inline' as const),
            })),
            outputDeclarations: (Array.isArray(wl.outputDeclarations) ? wl.outputDeclarations : []) as PeerSubmitWorkloadInput['spec']['outputDeclarations'],
            cpuMillicores: wl.cpuMillicores,
            memoryBytes: Number(wl.memoryBytes),
            storageBytes: Number(wl.storageBytes),
            diskReadBps: wl.diskReadBps == null ? null : Number(wl.diskReadBps),
            diskWriteBps: wl.diskWriteBps == null ? null : Number(wl.diskWriteBps),
            pidsLimit: wl.pidsLimit,
            gpuCount: wl.gpuCount,
            gpuMemoryBytes: Number(wl.gpuMemoryBytes),
            requiredArch: wl.requiredArch,
            maxDurationSec: wl.maxDurationSec,
            priority: wl.priority,
            capabilities: wl.capabilities as PeerSubmitWorkloadInput['spec']['capabilities'],
            distributionStrategy: 'local_only',
            networkAccess: wl.networkAccess as PeerSubmitWorkloadInput['spec']['networkAccess'],
            allowedDestinations: [peer.peerInstallationId],
            dependencyIds: [],
            maxRetries: 0,
            workStealEligible: false,
            sideEffects: (wl.sideEffects as PeerSubmitWorkloadInput['spec']['sideEffects']) ?? 'unknown',
            idempotent: wl.idempotent,
            duplicateExecutionTolerant: wl.duplicateExecutionTolerant,
            stateOwnership: (wl.stateOwnership as PeerSubmitWorkloadInput['spec']['stateOwnership']) ?? 'external_stateful',
            checkpointSupport: (wl.checkpointSupport as PeerSubmitWorkloadInput['spec']['checkpointSupport']) ?? 'none',
            preemptionBehavior: (wl.preemptionBehavior as PeerSubmitWorkloadInput['spec']['preemptionBehavior']) ?? 'none',
            dataLocality: 'prefer_local',
          },
        } satisfies PeerSubmitWorkloadInput,
        timeoutMs: 25_000,
      });

      if (admission.data.workloadId !== wl.id) throw new Error('Unconfirmed peer workload identity');
      if (admission.data.accepted === false && admission.data.reason === 'PEER_WORKLOAD_QUOTA_EXCEEDED') {
        submittedToRemote = false;
        throw new Error('PEER_WORKLOAD_QUOTA_EXCEEDED');
      }
      if (admission.data.accepted !== true) throw new Error('Unconfirmed peer admission');
      // Include staging and submission RPC time, excluding the reservation wait.
      const transferOverheadMs = Math.round(staged.durationMs + performance.now() - submitStarted);
      const inputTransferredBytes = staged.totalBytesTransferred + staged.inputs.reduce(
        (sum, item) => sum + (item.dataBase64 ? Buffer.byteLength(item.dataBase64, 'base64') : 0), 0,
      );

      // A peer acknowledges admission before its host has started the allocation.
      await this.prisma.computeWorkload.updateMany({
        where: { id: wl.id, activeAttemptId: attemptId, state: 'preparing' },
        data: {
          executionInstallationId: peer.peerInstallationId,
          bytesTransferred: BigInt(inputTransferredBytes),
          transferDurationMs: Math.max(1, transferOverheadMs),
        },
      });
      await this.prisma.computeExecutionAttempt.updateMany({
        where: { id: attemptId, fenced: false, state: 'transferring' },
        data: { state: 'preparing' },
      });

      const session = await this.upsertAssistanceSession(orgId, {
        role: 'requester',
        localInstallationId: identity.installationId,
        remoteInstallationId: peer.peerInstallationId,
        peerId: peer.id,
        tasksTransferredInc: 1,
        cpuMillicores: wl.cpuMillicores,
        memoryBytes: Number(wl.memoryBytes),
        transferOverheadMs,
      });

      this.bus.emit('compute.workload_dispatched', {
        orgId,
        actor: currentActor(),
        workloadId: wl.id,
        attemptId,
        destinationInstallationId: peer.peerInstallationId,
        reservationId,
      });

      // Monitor remote peer progress safely
      const deadline = Date.now() + (wl.maxDurationSec + 20) * 1000;
      let lastRenew = Date.now();
      let observedRunning = false;
      let remoteOutcome: PeerExecutionStatus | null = null;

      while (Date.now() < deadline) {
        const cur = await this.prisma.computeWorkload.findUnique({ where: { id: wl.id }, select: { state: true } });
        if (cur?.state === 'cancel_requested') {
          await this.peerClient.callTrustedPeer({
            identity,
            peer,
            method: 'POST',
            path: `/api/v1/connect/peer/compute/workloads/${wl.id}/cancel`,
            body: { attemptId, reservationId },
            timeoutMs: 10_000,
          }).catch(() => undefined);
        }
        if (Date.now() - lastRenew > 20_000) {
          lastRenew = Date.now();
          await this.peerClient.callTrustedPeer({
            identity,
            peer,
            method: 'POST',
            path: `/api/v1/connect/peer/compute/reservations/${reservationId}/renew`,
            body: { leaseSeconds: 120 },
            timeoutMs: 6_000,
          }).catch(() => undefined);
        }

        try {
          const st = await this.peerClient.callTrustedPeer<PeerExecutionStatus>({
            identity,
            peer,
            method: 'POST',
            path: `/api/v1/connect/peer/compute/workloads/${wl.id}/status`,
            body: {},
            timeoutMs: 8_000,
          });
          if (st.data.workloadId !== wl.id || st.data.originAttemptId !== attemptId ||
              st.data.reservationId !== reservationId || st.data.executionInstallationId !== peer.peerInstallationId) {
            throw new Error('Peer reported a different execution attempt');
          }
          if (st.data.state === 'running' && !observedRunning) {
            await this.prisma.$transaction(async (tx) => {
              const changed = await tx.computeExecutionAttempt.updateMany({
                where: { id: attempt.id, state: 'preparing', fenced: false },
                data: { state: 'running' },
              });
              if (changed.count) {
                await tx.computeWorkload.updateMany({
                  where: { id: wl.id, activeAttemptId: attempt.id, state: 'preparing' },
                  data: { state: 'running', startedAt: wl.startedAt ?? new Date() },
                });
              }
            });
            observedRunning = true;
          }
          if (st.data && ['completed', 'failed', 'cancelled', 'preempted'].includes(st.data.state)) {
            remoteOutcome = st.data;
            break;
          }
        } catch {
          // Network interruption while already submitted -> Outcome unknown! Fence & do not duplicate!
          await this.prisma.computeExecutionAttempt.update({
            where: { id: attemptId },
            data: { state: 'outcome_unknown', outcomeCertainty: 'unknown', fenced: true, failureReason: 'Lost peer connectivity during remote execution' },
          });
          await this.prisma.computeWorkload.updateMany({
            where: { id: wl.id, activeAttemptId: attemptId, state: { in: ['running', 'preparing'] } },
            data: { state: 'outcome_unknown', failureReason: 'Destination became unreachable; outcome pending reconciliation' },
          });
          await this.prisma.computeWorkloadEvent.create({
            data: {
              organizationId: orgId,
              workloadId: wl.id,
              attemptId,
              eventType: 'outcome_unknown',
              previousState: 'running',
              nextState: 'outcome_unknown',
              actorInstallationId: identity.installationId,
              detail: `Lost connection to ${peer.displayName}; halted retries until reconciliation confirms remote outcome`,
            },
          });
          return;
        }
        await new Promise((r) => setTimeout(r, 250));
      }

      if (!remoteOutcome) {
        await this.prisma.computeExecutionAttempt.update({
          where: { id: attemptId },
          data: { state: 'outcome_unknown', outcomeCertainty: 'unknown', fenced: true, failureReason: 'Timed out polling remote execution' },
        });
        await this.prisma.computeWorkload.updateMany({
          where: { id: wl.id, activeAttemptId: attemptId, state: { in: ['running', 'preparing'] } },
          data: { state: 'outcome_unknown', failureReason: 'Timed out waiting for peer outcome; reconciliation required' },
        });
        return;
      }

      await this.peerClient.callTrustedPeer({
        identity,
        peer,
        method: 'POST',
        path: `/api/v1/connect/peer/compute/reservations/${reservationId}/release`,
        body: {},
        timeoutMs: 10_000,
      }).catch(() => undefined);

      if (remoteOutcome.state === 'completed') {
        if (await this.acceptPeerResult(orgId, wl, attemptId, peer.id, remoteOutcome)) {
          await this.prisma.computeAssistanceSession.update({
            where: { id: session.id },
            data: { tasksCompleted: { increment: 1 } },
          }).catch(() => undefined);
        }
      } else if (remoteOutcome.state === 'preempted') {
        await this.prisma.computeAssistanceSession.update({
          where: { id: session.id },
          data: { reclamationEvents: { increment: 1 } },
        }).catch(() => undefined);
        await this.handleAttemptInterruption(orgId, wl, remoteOutcome.failureReason ?? 'Preempted by destination protection', {
          attemptId,
          preempted: true,
          cleanupStatus: remoteOutcome.cleanupStatus ?? 'partial',
          logs: remoteOutcome.logsTail ?? '',
        });
      } else if (remoteOutcome.state === 'cancelled') {
        await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'cancelled', remoteOutcome.failureReason ?? 'Cancelled');
      } else {
        await this.handleAttemptInterruption(orgId, wl, remoteOutcome.failureReason ?? 'Remote execution failed', {
          attemptId,
          exitCode: remoteOutcome.exitCode,
          cleanupStatus: remoteOutcome.cleanupStatus ?? 'partial',
          logs: remoteOutcome.logsTail ?? '',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const wl = await this.prisma.computeWorkload.findUnique({ where: { id: workloadId } });
      if (submittedToRemote && wl && attemptId) {
        await this.prisma.computeExecutionAttempt.update({
          where: { id: attemptId },
          data: { state: 'outcome_unknown', outcomeCertainty: 'unknown', fenced: true, failureReason: msg },
        }).catch(() => undefined);
        await this.prisma.computeWorkload.updateMany({
          where: { id: wl.id, activeAttemptId: attemptId, state: { in: ['running', 'preparing'] } },
          data: { state: 'outcome_unknown', failureReason: msg },
        }).catch(() => undefined);
      } else if (wl) {
        const peer = await this.prisma.connectPeer.findUnique({ where: { id: peerId } });
        if (reservationId && peer) {
          await this.peerClient.callTrustedPeer({
            identity,
            peer,
            method: 'POST',
            path: `/api/v1/connect/peer/compute/reservations/${reservationId}/release`,
            body: {},
            timeoutMs: 6_000,
          }).catch(() => undefined);
        }
        if (wl.claimVersion !== claimVersion || TERMINAL_STATES.has(wl.state as ComputeWorkloadState) || wl.state === 'cancel_requested') {
          if (attemptId) {
            await this.prisma.computeExecutionAttempt.updateMany({
              where: { id: attemptId, state: 'transferring' },
              data: { state: 'cancelled', fenced: true, endedAt: new Date() },
            });
            if (wl.state === 'cancel_requested' && wl.activeAttemptId === attemptId) {
              await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'cancelled', 'Cancelled during staging');
            }
          }
          return;
        }
        // Transient admission saturation/quota/policy rejection before remote start must re-queue
        // without consuming retry budget and refresh cached peer availability.
        const isTransientAdmissionDefer =
          /quota|max concurrent|409|429|503|CONFLICT|BUSY|MAX_WORKLOADS|INSUFFICIENT_|CONTRIBUTION_DISABLED|EMERGENCY_STOP_ACTIVE|PROTECTION_CRITICAL|PROTECTION_RESTRICTED|TELEMETRY_STALE|SCHEDULE_INACTIVE|NODE_OFFLINE|PEER_NOT_AUTHORIZED/i.test(
            msg,
          );
        if (isTransientAdmissionDefer) {
          const policyChanged = /CONTRIBUTION_DISABLED|EMERGENCY_STOP_ACTIVE|PROTECTION_CRITICAL|PROTECTION_RESTRICTED|PEER_NOT_AUTHORIZED|SCHEDULE_INACTIVE/i.test(msg);
          if (peer) this.peerBackoffUntil.set(peer.peerInstallationId, Date.now() + (policyChanged ? 5000 : 1500));
          if (attemptId) {
            await this.prisma.computeExecutionAttempt.update({
              where: { id: attemptId },
              data: { state: 'rejected', failureReason: msg, endedAt: new Date() },
            }).catch(() => undefined);
          }
          await this.prisma.computeWorkload.updateMany({
            where: { id: wl.id, state: wl.state, claimVersion },
            data: { state: 'queued', executionInstallationId: null, activeAttemptId: null },
          });
          this.log.warn(`Transient admission defer for workload ${wl.id} (${peer?.displayName ?? 'local'}): ${msg}`);
          await this.prisma.computeWorkloadEvent.create({
            data: {
              organizationId: orgId,
              workloadId: wl.id,
              attemptId: attemptId ?? null,
              eventType: 'requeued_admission_busy',
              previousState: wl.state,
              nextState: 'queued',
              actorInstallationId: identity.installationId,
              detail: `Deferred pre-start admission (${msg}); re-queued without consuming retry budget`,
            },
          });
          return;
        }
        await this.handleAttemptInterruption(orgId, wl, msg, { attemptId });
      }
    } finally {
      this.inFlightExecutions.delete(workloadId);
    }
  }

  private async acceptPeerResult(
    orgId: string, wl: ComputeWorkload, attemptId: string, peerId: string, result: PeerExecutionStatus,
  ) {
    const failure = result.exitCode !== 0 || result.cleanupStatus !== 'verified'
      ? 'Peer did not confirm successful exit and cleanup'
      : outputFailure(wl.outputDeclarations, result.outputManifest, wl.storageBytes);
    if (failure) {
      await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'failed', failure, { cleanupStatus: result.cleanupStatus });
      return false;
    }
    const retrievalStarted = performance.now();
    const files: ComputeWorkloadOutputArtifactView[] = [];
    try {
      for (const file of result.outputManifest) {
        if (file.dataBase64 != null) {
          files.push({ ...file, storageRef: undefined });
        } else {
          await this.artifactTransfer.retainPeerOutput(orgId, peerId, file.sha256, file.sizeBytes);
          files.push({ ...file, storageRef: `origin-cas:${file.sha256}` });
        }
      }
    } catch (err) {
      await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'failed', `Output retrieval failed: ${String(err).slice(0, 300)}`,
        { cleanupStatus: result.cleanupStatus });
      return false;
    }
    return this.finalizeSuccess(orgId, wl.id, attemptId, {
      exitCode: 0, cleanupStatus: result.cleanupStatus, logs: result.logsTail ?? '', outputFiles: files,
      batchId: wl.batchId, actorInstallationId: result.executionInstallationId,
      retrievalMs: Math.round(performance.now() - retrievalStarted),
      peerPrepMs: result.prepDurationMs,
      remoteBytes: files.reduce((sum, file) => sum + file.sizeBytes, 0),
    });
  }

  /** Reconcile any origin workloads in `outcome_unknown` when peer connectivity returns. */
  async resolveRemoteUnknownWorkloads(orgId: string): Promise<number> {
    const unknown = await this.prisma.computeWorkload.findMany({
      where: {
        organizationId: orgId, state: { in: ['outcome_unknown', 'cancel_requested'] }, hopCount: 0,
        ...(this.unknownCursor ? { id: { gt: this.unknownCursor } } : {}),
      },
      orderBy: { id: 'asc' },
      include: { attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 } },
      take: 10,
    });
    this.unknownCursor = unknown.length === 10 ? unknown.at(-1)?.id : undefined;
    if (!unknown.length) return 0;

    const identity = await this.identityService.ensureIdentity(orgId);
    let resolved = 0;

    await Promise.all(unknown.map(async (wl) => {
      const att = wl.attempts[0];
      if (!att || !att.peerId || wl.activeAttemptId !== att.id || this.inFlightExecutions.has(wl.id)) return;
      const peer = await this.prisma.connectPeer.findUnique({ where: { id: att.peerId } });
      if (!peer || peer.trustStatus !== 'trusted') return;

      try {
        if (wl.state === 'cancel_requested') {
          await this.peerClient.callTrustedPeer({
            identity, peer, method: 'POST', path: `/api/v1/connect/peer/compute/workloads/${wl.id}/cancel`,
            body: { attemptId: att.id, reservationId: att.reservationId }, timeoutMs: 6_000,
          });
        }
        const st = await this.peerClient.callTrustedPeer<PeerExecutionStatus>({
          identity,
          peer,
          method: 'POST',
          path: `/api/v1/connect/peer/compute/workloads/${wl.id}/status`,
          body: {},
          timeoutMs: 6_000,
        });
        if (st.data?.workloadId !== wl.id || st.data.originAttemptId !== att.id ||
            st.data.reservationId !== att.reservationId || st.data.executionInstallationId !== peer.peerInstallationId) return;
        if (st.data.state === 'completed') {
          await this.acceptPeerResult(orgId, wl, att.id, peer.id, st.data);
          resolved++;
        } else if (st.data.state === 'preempted') {
          await this.handleAttemptInterruption(orgId, wl, st.data.failureReason ?? 'Preempted remotely', {
            attemptId: att.id,
            preempted: true,
            outcomeUnknown: st.data.cleanupStatus !== 'verified',
            cleanupStatus: st.data.cleanupStatus ?? 'partial',
            logs: st.data.logsTail ?? '',
          });
          resolved++;
        } else if (st.data.state === 'failed' || st.data.state === 'cancelled') {
          await this.markFinalWorkloadState(orgId, wl.id, att.id, st.data.state, st.data.failureReason ?? 'Remote execution ended');
          resolved++;
        }
      } catch (err) {
        this.log.warn(`Failed to reconcile outcome_unknown workload ${wl.id} with peer ${peer.displayName}: ${String(err)}`);
      }
    }));
    return resolved;
  }

  /** Destination handler for authenticated incoming cooperative peer workload submissions. */
  async handleIncomingPeerWorkload(ctx: AuthenticatedPeerContext, input: PeerSubmitWorkloadInput): Promise<{ accepted: boolean; workloadId: string; reason?: string }> {
    const orgId = ctx.identity.organizationId;
    if (!ctx.peer.inboundPermissions.includes('compute:workloads:execute')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:workloads:execute permission');
    }
    if ((input.spec.inputArtifacts?.length ?? 0) > 0 && !ctx.peer.inboundPermissions.includes('compute:artifacts:transfer')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:artifacts:transfer permission');
    }
    if (input.hopCount > 1) {
      throw problem(403, 'WORKLOAD_FORWARDING_DENIED', 'Refusing forwarded peer workload (anti-loop policy)');
    }
    validateWorkloadDefinition(input.spec);

    const [cfg, policy] = await Promise.all([
      this.scheduler.ensureConfig(orgId),
      this.policyService.ensureLocalPolicy(orgId),
    ]);
    if (!cfg.resourceSharingEnabled || !policy.enabled || policy.emergencyStopActive) {
      throw problem(403, 'RESOURCE_SHARING_DISABLED', 'Destination server has disabled resource sharing or contribution');
    }
    if (input.expectedConfigRevision != null && input.expectedConfigRevision !== cfg.configRevision) {
      throw conflict('SHARING_REVISION_STALE', 'Sharing configuration revision changed before workload admission');
    }
    const sealedEnv = input.spec.env && Object.keys(input.spec.env).length > 0 ? this.secrets.seal(JSON.stringify(input.spec.env)) : null;

    const admitted = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_scheduler_config WHERE "organizationId" = ${orgId} FOR UPDATE`;
      const current = await tx.computeSchedulerConfig.findUnique({ where: { organizationId: orgId } });
      if (!current?.resourceSharingEnabled || current.configRevision !== cfg.configRevision) {
        throw conflict('SHARING_REVISION_STALE', 'Sharing configuration changed before admission');
      }
      const resv = await lockReservation(tx, input.reservationId, orgId);
      if (!resv) throw notFound('Reservation');
      if (resv.requestingInstallationId !== ctx.peer.peerInstallationId || resv.destinationInstallationId !== ctx.identity.installationId) {
        throw problem(403, 'RESERVATION_OWNERSHIP_DENIED', 'Reservation does not belong to this peer');
      }
      await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${input.workloadId} FOR UPDATE`;
      const existing = await tx.computeWorkload.findUnique({ where: { id: input.workloadId } });
      if (existing && (existing.organizationId !== orgId || existing.remoteOriginPeerInstallationId !== ctx.peer.peerInstallationId)) {
        throw problem(403, 'WORKLOAD_OWNERSHIP_DENIED', 'Workload does not belong to this peer');
      }
      if (existing?.remoteAttemptId === input.attemptId && existing.remoteReservationId === input.reservationId) return false;
      if (resv.state !== 'accepted' || resv.expiresAt <= new Date() || resv.allocation ||
          resv.runtime !== input.spec.runtime || resv.workloadCategory !== input.spec.category) {
        throw conflict('RESERVATION_NOT_READY', 'Reservation cannot admit this workload');
      }
      const activeFromPeer = await tx.computeWorkload.count({
        where: {
          organizationId: orgId,
          remoteOriginPeerInstallationId: ctx.peer.peerInstallationId,
          state: { in: ['preparing', 'running', 'collecting_results'] },
        },
      });
      if (activeFromPeer >= cfg.maxInboundPerPeer) {
        return 'busy' as const;
      }

      if (existing) {
        if (['completed', 'cancelled', 'preparing', 'transferring', 'running', 'collecting_results'].includes(existing.state)) {
          throw conflict('WORKLOAD_ALREADY_EXECUTED', `Replay denied: workload is already in state "${existing.state}"`);
        }
        if (existing.state !== 'preempted' && existing.state !== 'failed') {
          throw conflict('WORKLOAD_STATE_INVALID', `Cannot restart workload in state "${existing.state}"`);
        }
        assertValidWorkloadTransition(existing.state as ComputeWorkloadState, 'preparing');
        await tx.computeExecutionAttempt.updateMany({
          where: { workloadId: existing.id, fenced: false },
          data: { fenced: true },
        });
        await tx.computeWorkload.update({
          where: { id: existing.id },
          data: {
            state: 'preparing',
            activeAttemptId: null,
            remoteAttemptId: input.attemptId,
            remoteReservationId: input.reservationId,
            failureReason: null,
            completedAt: null,
            claimVersion: { increment: 1 },
            cpuMillicores: resv.cpuMillicores,
            memoryBytes: resv.memoryBytes,
            storageBytes: resv.storageBytes,
            diskReadBps: resv.diskReadBps,
            diskWriteBps: resv.diskWriteBps,
            pidsLimit: resv.pidsLimit,
          },
        });
      } else {
        await tx.computeWorkload.create({
          data: {
            id: input.workloadId,
            organizationId: orgId,
            originInstallationId: ctx.peer.peerInstallationId,
            executionInstallationId: ctx.identity.installationId,
            ownerUserId: 'peer',
            idempotencyKey: `peer-${ctx.peer.peerInstallationId}-${input.workloadId}`,
            name: input.spec.name,
            category: input.spec.category,
            runtime: input.spec.runtime,
            image: input.spec.image,
            imageDigest: input.spec.imageDigest,
            command: input.spec.command,
            arguments: JSON.parse(JSON.stringify(input.spec.arguments)),
            envVarsEncrypted: sealedEnv,
            inputArtifacts: JSON.parse(JSON.stringify(input.spec.inputArtifacts)),
            outputDeclarations: JSON.parse(JSON.stringify(input.spec.outputDeclarations)),
            cpuMillicores: resv.cpuMillicores,
            memoryBytes: resv.memoryBytes,
            storageBytes: resv.storageBytes,
            diskReadBps: resv.diskReadBps,
            diskWriteBps: resv.diskWriteBps,
            pidsLimit: resv.pidsLimit,
            requiredArch: input.spec.requiredArch ?? null,
            maxDurationSec: input.spec.maxDurationSec,
            priority: input.spec.priority,
            capabilities: input.spec.capabilities,
            distributionStrategy: 'local_only',
            networkAccess: input.spec.networkAccess,
            allowedDestinations: [ctx.identity.installationId],
            maxRetries: 0,
            state: 'preparing',
            workStealEligible: false,
            hopCount: 1,
            allowForwarding: false,
            sideEffects: input.spec.sideEffects ?? 'unknown',
            idempotent: input.spec.idempotent ?? false,
            duplicateExecutionTolerant: input.spec.duplicateExecutionTolerant ?? false,
            stateOwnership: input.spec.stateOwnership ?? 'external_stateful',
            checkpointSupport: input.spec.checkpointSupport ?? 'none',
            preemptionBehavior: input.spec.preemptionBehavior ?? 'none',
            dataLocality: 'strict_local',
            claimVersion: 1,
            remoteOriginPeerInstallationId: ctx.peer.peerInstallationId,
            remoteAttemptId: input.attemptId,
            remoteReservationId: input.reservationId,
            secretNames: input.spec.secretNames,
            queuedAt: new Date(),
          },
        });
      }
      return true;
    });
    if (admitted === 'busy') return { accepted: false, workloadId: input.workloadId, reason: 'PEER_WORKLOAD_QUOTA_EXCEEDED' };
    if (!admitted) return { accepted: true, workloadId: input.workloadId };

    await this.upsertAssistanceSession(orgId, {
      role: 'provider',
      localInstallationId: ctx.identity.installationId,
      remoteInstallationId: ctx.peer.peerInstallationId,
      peerId: ctx.peer.id,
      tasksTransferredInc: 1,
      cpuMillicores: input.spec.cpuMillicores,
      memoryBytes: input.spec.memoryBytes,
      transferOverheadMs: 0,
    });

    void this.executeLocalAttempt(orgId, input.workloadId, {
      existingReservationId: input.reservationId,
      peerAttemptId: input.attemptId,
      peerOriginInstallationId: ctx.peer.peerInstallationId,
    }).catch((e) => this.log.error(`Inbound peer workload error for ${input.workloadId}: ${String(e)}`));

    return { accepted: true, workloadId: input.workloadId };
  }

  async handlePeerWorkloadStatus(ctx: AuthenticatedPeerContext, workloadId: string, verifyRuntime = false) {
    if (!ctx.peer.inboundPermissions.includes('compute:workloads:read') && !ctx.peer.inboundPermissions.includes('compute:workloads:execute')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:workloads:read permission');
    }
    const wl = await this.prisma.computeWorkload.findUnique({ where: { id: workloadId, organizationId: ctx.identity.organizationId } });
    if (!wl) throw notFound('Workload');
    if (wl.remoteOriginPeerInstallationId !== ctx.peer.peerInstallationId) {
      throw problem(403, 'WORKLOAD_OWNERSHIP_DENIED', 'Workload belongs to another peer');
    }
    const att = await this.prisma.computeExecutionAttempt.findFirst({
      where: { workloadId: wl.id },
      orderBy: { attemptNumber: 'desc' },
    });
    if (
      ['preparing', 'running', 'collecting_results'].includes(wl.state) &&
      att?.allocationId && att.id === wl.activeAttemptId && !att.fenced && att.reservationId === wl.remoteReservationId &&
      !this.inFlightExecutions.has(wl.id)
    ) {
      await this.reconcileDetachedLocalAttempt(ctx.identity.organizationId, wl, {
        id: att.id,
        allocationId: att.allocationId,
        reservationId: att.reservationId,
      }).catch((e) => this.log.warn(`Detached attempt reconciliation error for ${wl.id}: ${String(e)}`));
    }
    const freshWl = await this.prisma.computeWorkload.findUniqueOrThrow({ where: { id: wl.id } });
    const freshAtt = await this.prisma.computeExecutionAttempt.findFirst({
      where: { workloadId: freshWl.id },
      orderBy: { attemptNumber: 'desc' },
    });
    const allocation = freshAtt?.allocationId && freshWl.activeAttemptId === freshAtt.id && !freshAtt.fenced
      ? await this.prisma.computeAllocation.findFirst({
          where: {
            id: freshAtt.allocationId,
            organizationId: ctx.identity.organizationId,
            installationId: ctx.identity.installationId,
            reservationId: freshAtt.reservationId!,
          },
        })
      : null;
    let runtimeVerified = false;
    if (verifyRuntime && allocation?.state === 'running' && freshWl.state === 'running' && freshAtt?.state === 'running') {
      const live = await this.hostAgent.get<{ allocationId: string; state: string }>(
        `/v1/compute/workloads/status?allocationId=${encodeURIComponent(allocation.id)}`,
      );
      runtimeVerified = live.allocationId === allocation.id && live.state === 'running';
    }
    const manifest = (Array.isArray(freshWl.outputManifest) ? freshWl.outputManifest : []) as unknown as ComputeWorkloadOutputArtifactView[];
    const inlineOutputs = ((freshWl.resultSummary as Record<string, unknown> | null)?.outputsInline ?? []) as Array<{
      relativePath: string;
      dataBase64?: string;
    }>;
    const inlineMap = new Map(inlineOutputs.map((o) => [o.relativePath, o.dataBase64]));
    return {
      workloadId: freshWl.id,
      originAttemptId: freshWl.remoteAttemptId,
      reservationId: freshWl.remoteReservationId,
      allocationId: allocation?.id,
      executionInstallationId: ctx.identity.installationId,
      cleanupStatus: freshAtt?.cleanupStatus,
      prepDurationMs: freshWl.prepDurationMs,
      runtimeVerified: runtimeVerified && allocation?.executionIdentity === freshWl.remoteAttemptId && allocation?.reservationId === freshWl.remoteReservationId,
      state: freshWl.state as ComputeWorkloadState,
      exitCode: freshAtt?.exitCode ?? null,
      logsTail: freshWl.logsTail,
      outputManifest: manifest.map((m) => (inlineMap.has(m.relativePath) ? { ...m, dataBase64: inlineMap.get(m.relativePath) } : m)),
      failureReason: freshWl.failureReason,
    };
  }

  private async readAllocationStatus(allocationId: string) {
    const path = `/v1/compute/workloads/status?allocationId=${encodeURIComponent(allocationId)}`;
    const read = () => this.hostAgent.get<{ allocationId: string; state: string; exitCode?: number }>(path, 5000);
    const status = await read().catch(async () => {
      await new Promise(resolve => setTimeout(resolve, 200));
      return read();
    });
    if (status.allocationId !== allocationId) throw new Error('Agent returned status for another allocation');
    return status;
  }

  // Persist the validated result before the workspace can disappear. The pending
  // envelope is not a public manifest and can only be promoted by this attempt.
  private async storeLocalResults(
    orgId: string, wl: ComputeWorkload, attemptId: string, reservationId: string, allocationId: string,
    files: ComputeWorkloadOutputArtifactView[], logs: string, installationId: string,
  ) {
    const saved = await this.prisma.computeExecutionAttempt.updateMany({
      where: { id: attemptId, organizationId: orgId, workloadId: wl.id, allocationId, reservationId, fenced: false,
        state: { in: ['preparing', 'running'] }, workload: { activeAttemptId: attemptId } },
      data: { state: 'collecting_results', exitCode: 0, logs: logs.slice(-8192),
        outputManifest: JSON.parse(JSON.stringify({ pending: files })) },
    });
    if (!saved.count) return;
    await this.settleLocalResults(orgId, wl, attemptId, reservationId, allocationId, files, logs, installationId);
  }

  private async settleLocalResults(
    orgId: string, wl: ComputeWorkload, attemptId: string, reservationId: string, allocationId: string,
    files: ComputeWorkloadOutputArtifactView[], logs: string, installationId: string,
    prior?: { id: string; state: string; cleanupStatus: string } | null,
  ) {
    let clean = prior?.id === allocationId && prior.state === 'terminated' && prior.cleanupStatus === 'verified';
    for (let i = 0; !clean && i < 2; i++) {
      const released = await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => null);
      clean = released?.id === reservationId && released.allocation?.id === allocationId &&
        released.allocation.cleanupStatus === 'verified' && released.allocation.state === 'terminated';
    }
    const failure = clean ? outputFailure(wl.outputDeclarations, files, wl.storageBytes) : 'Allocation cleanup is unconfirmed';
    if (failure) {
      await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'failed', failure, {
        cleanupStatus: clean ? 'verified' : 'partial', exitCode: 0, logs,
      });
      return;
    }
    await this.finalizeSuccess(orgId, wl.id, attemptId, {
      exitCode: 0, cleanupStatus: 'verified', logs, outputFiles: files, batchId: wl.batchId, actorInstallationId: installationId,
    });
  }

  /**
   * Reconcile a detached local workload after an API restart by querying live host-agent container
   * state, collecting outputs if exited cleanly, and verifying reservation/cgroup cleanup.
   */
  private async reconcileDetachedLocalAttempt(
    orgId: string,
    wl: ComputeWorkload,
    att: { id: string; allocationId: string | null; reservationId: string | null },
  ): Promise<void> {
    if (!att.allocationId || this.inFlightExecutions.has(wl.id)) return;
    this.inFlightExecutions.add(wl.id);
    try {
      const identity = await this.identityService.ensureIdentity(orgId);
      let status: { state: string; exitCode?: number } | null = null;
      try {
        status = await this.readAllocationStatus(att.allocationId);
      } catch {
        // A failed read cannot distinguish a busy host from a dead container.
        // Leave the existing lease in force and let the next tick reconcile it.
        const lease = att.reservationId && await this.prisma.computeReservation.findUnique({
          where: { id: att.reservationId }, include: { allocation: true },
        });
        if (lease && lease.allocation?.id === att.allocationId && lease.allocation.state === 'terminated' &&
            lease.allocation.cleanupStatus === 'verified') {
          await this.markFinalWorkloadState(orgId, wl.id, att.id, 'failed', 'Allocation terminated without a verified result', { cleanupStatus: 'verified' });
        } else {
          this.detachedAttempts.set(att.id, 0);
        }
        return;
      }

      if (status.state === 'running' || status.state === 'starting') {
        if (wl.state === 'cancel_requested') {
          const released = att.reservationId ? await this.releaseReservation.executeInternal(att.reservationId, orgId) : null;
          if (released?.allocation?.cleanupStatus === 'verified') {
            await this.markFinalWorkloadState(orgId, wl.id, att.id, 'cancelled', 'Cancelled after restart', { cleanupStatus: 'verified' });
          }
        } else if (wl.hopCount === 0 && att.reservationId && Date.now() >= (this.detachedAttempts.get(att.id) ?? 0)) {
          await this.renewReservation.executeInternal(att.reservationId, orgId, { leaseSeconds: 120 });
          this.detachedAttempts.set(att.id, Date.now() + 20_000);
        }
        return;
      }
      if (status.state === 'preparing' || status.state === 'prepared' || status.state === 'preparing_env') {
        await this.hostAgent.post('/v1/compute/workloads/terminate', { allocationId: att.allocationId }).catch(() => undefined);
        const relPrep = att.reservationId ? await this.releaseReservation.executeInternal(att.reservationId, orgId).catch(() => null) : null;
        const cleanupPrep = (relPrep?.allocation?.cleanupStatus as ComputeCleanupStatus | undefined) ?? 'partial';
        await this.markFinalWorkloadState(
          orgId,
          wl.id,
          att.id,
          'failed',
          'Execution aborted during preparation by API restart prior to container start',
          { cleanupStatus: cleanupPrep },
        );
        return;
      }

      const { logs } = await this.hostAgent
        .get<{ logs: string }>(`/v1/compute/workloads/logs?allocationId=${encodeURIComponent(att.allocationId)}&tail=200`)
        .catch(() => ({ logs: '' }));

      let outputFiles: ComputeWorkloadOutputArtifactView[] = [];
      let collectionFailed = false;
      if (status.state === 'exited' && status.exitCode === 0) {
        const collected = await this.hostAgent
          .post<HostCollectResultsResponse>('/v1/compute/workloads/collect-results', {
            allocationId: att.allocationId,
            includeContent: true,
            maxBytes: wl.isPartition ? 512 * 1024 : 64 * 1024,
          })
          .catch(() => {
            collectionFailed = true;
            return { files: [] };
          });
        outputFiles = collected.files;
      }

      if (status.state === 'exited' && status.exitCode === 0 && att.reservationId && !collectionFailed &&
          !outputFailure(wl.outputDeclarations, outputFiles, wl.storageBytes)) {
        await this.storeLocalResults(orgId, wl, att.id, att.reservationId, att.allocationId, outputFiles, logs, identity.installationId);
        return;
      }
      const rel = att.reservationId ? await this.releaseReservation.executeInternal(att.reservationId, orgId).catch(() => null) : null;
      const cleanupStatus = (rel?.allocation?.cleanupStatus as ComputeCleanupStatus | undefined) ?? 'partial';

      const failure = collectionFailed ? 'Failed to collect workload outputs'
        : cleanupStatus !== 'verified' ? 'Allocation cleanup is unconfirmed'
        : outputFailure(wl.outputDeclarations, outputFiles, wl.storageBytes);

      if (status.state === 'exited' && status.exitCode === 0) {
        await this.markFinalWorkloadState(orgId, wl.id, att.id, 'failed', failure ?? 'Missing result reservation', { cleanupStatus, logs });
      } else {
        const finalState = status.state === 'reconciling' ? 'preempted' : 'failed';
        await this.markFinalWorkloadState(
          orgId,
          wl.id,
          att.id,
          finalState,
          finalState === 'preempted' ? 'Reclaimed by host protection during API restart' : `Container exited with code ${status.exitCode ?? 'unknown'}`,
          { cleanupStatus, logs },
        );
      }
    } finally {
      this.inFlightExecutions.delete(wl.id);
    }
  }

  async cancelWorkload(orgId: string, workloadId: string, opts?: { peerOriginInstallationId: string; peerAttemptId: string; peerReservationId: string }): Promise<ComputeWorkloadView> {
    const identity = await this.identityService.ensureIdentity(orgId);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${workloadId} AND "organizationId" = ${orgId} FOR UPDATE`;
      const wl = await tx.computeWorkload.findUnique({ where: { id: workloadId, organizationId: orgId } });
      if (!wl) throw notFound('Workload');
      if (opts?.peerOriginInstallationId && wl.remoteOriginPeerInstallationId !== opts.peerOriginInstallationId) {
        throw problem(403, 'WORKLOAD_OWNERSHIP_DENIED', 'Peer cannot cancel another peer workload');
      }
      if (opts && (wl.remoteAttemptId !== opts.peerAttemptId || wl.remoteReservationId !== opts.peerReservationId)) {
        throw conflict('ATTEMPT_CHANGED', 'Cancellation belongs to a different workload attempt');
      }
      if (TERMINAL_STATES.has(wl.state as ComputeWorkloadState)) {
        return tx.computeWorkload.findUniqueOrThrow({
          where: { id: wl.id },
          include: { attempts: true, dependencies: { select: { dependsOnWorkloadId: true } } },
        });
      }
      if (
        ['submitted', 'validating', 'queued', 'retrying', 'scheduling', 'reserving'].includes(wl.state) ||
        (wl.state === 'preparing' && !wl.activeAttemptId && !this.inFlightExecutions.has(wl.id))
      ) {
        return tx.computeWorkload.update({
          where: { id: wl.id },
          data: { state: 'cancelled', failureReason: 'Cancelled before execution', completedAt: new Date() },
          include: { attempts: true, dependencies: { select: { dependsOnWorkloadId: true } } },
        });
      }
      return tx.computeWorkload.update({
        where: { id: wl.id },
        data: { state: 'cancel_requested' },
        include: { attempts: true, dependencies: { select: { dependsOnWorkloadId: true } } },
      });
    });

    await this.refreshBatchSummary(orgId, updated.batchId);
    if (updated.parentPlanId && updated.state === 'cancelled') {
      this.notifyPlanHooks(orgId, updated.id);
    }
    this.bus.emit('compute.workload_cancelled', {
      orgId,
      actor: currentActor(),
      workloadId: updated.id,
      reason: updated.failureReason ?? 'Administrator requested cancellation',
    });
    void identity;
    return mapWorkload(updated);
  }

  /** Atomic pending-task work stealing endpoint bound to authenticated peer identity & authoritative network-aware scheduler. */
  async handlePeerStealRequest(ctx: AuthenticatedPeerContext, input: PeerStealRequestInput) {
    if (!ctx.peer.inboundPermissions.includes('compute:assistance:request')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:assistance:request permission');
    }
    const authenticatedPeerInstallId = ctx.peer.peerInstallationId;
    if (input.requestingInstallationId && input.requestingInstallationId !== authenticatedPeerInstallId) {
      throw problem(403, 'PEER_IDENTITY_MISMATCH', 'Supplied requestingInstallationId does not match authenticated peer identity');
    }

    const orgId = ctx.identity.organizationId;
    const cfg = await this.scheduler.ensureConfig(orgId);
    if (!cfg.workStealingEnabled || !canConsumeRemote(cfg, authenticatedPeerInstallId)) {
      return { claimed: [] };
    }
    if (input.expectedConfigRevision != null && input.expectedConfigRevision !== cfg.configRevision) {
      return { claimed: [] };
    }

    const peerInv = await this.prisma.computeNodeInventory.findUnique({
      where: { organizationId_installationId: { organizationId: orgId, installationId: authenticatedPeerInstallId } },
      select: { arch: true },
    });
    const peerArch = input.arch ?? peerInv?.arch ?? null;

    const overload = await this.scheduler.evaluateOverload(orgId);
    if (overload.queuedCount === 0) return { claimed: [] };
    if (cfg.mode === 'automatic_assistance' && overload.state === 'normal') return { claimed: [] };

    const candidates = await this.prisma.computeWorkload.findMany({
      where: {
        organizationId: orgId,
        originInstallationId: ctx.identity.installationId,
        hopCount: 0,
        workStealEligible: true,
        state: 'queued',
        distributionStrategy: { not: 'local_only' },
        dataLocality: { not: 'strict_local' },
        cpuMillicores: { lte: input.availableCpuMillicores },
        memoryBytes: { lte: BigInt(input.availableMemoryBytes) },
      },
      include: {
        attempts: true,
        dependencies: { include: { dependsOnWorkload: { select: { id: true, state: true } } } },
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      take: Math.min(10, input.maxTasks * 3),
    });
    if (!candidates.length) return { claimed: [] };

    const claimed: Array<{ id: string; spec: Record<string, unknown> }> = [];
    for (const candidate of candidates) {
      if (claimed.length >= input.maxTasks) break;
      if (candidate.dependencies.some((d) => d.dependsOnWorkload.state !== 'completed')) continue;
      if (candidate.executionInstallationId && candidate.executionInstallationId !== authenticatedPeerInstallId) continue;
      if (candidate.allowedDestinations.length > 0 && !candidate.allowedDestinations.includes(authenticatedPeerInstallId)) continue;
      if (candidate.requiredArch && peerArch && candidate.requiredArch !== peerArch) continue;
      if (candidate.requiredArch && !peerArch) continue;
      if (input.availableStorageBytes != null && Number(candidate.storageBytes) > input.availableStorageBytes) continue;
      if (!input.supportedRuntimes.includes(candidate.runtime as 'docker' | 'restricted_host' | 'kvm_libvirt')) continue;
      if (
        !isRemoteExecutionEligible(candidate.capabilities, candidate.distributionStrategy, candidate.hopCount, {
          dataLocality: candidate.dataLocality,
          sideEffects: candidate.sideEffects,
          idempotent: candidate.idempotent,
        })
      ) {
        continue;
      }

      // Mandatory Phase 4.1 gate: EVERY steal claim must pass the exact same authoritative
      // network-aware performance-benefit & confidence evaluation as push offloading.
      const placement = await this.scheduler.selectDestination({
        orgId,
        workload: mapWorkload(candidate),
        targetInstallationId: authenticatedPeerInstallId,
        trigger: 'work_steal',
        refreshPeers: false,
      });
      if (!placement.selected) {
        await this.recordDeferral(candidate, placement.decisionData);
        continue;
      }
      if (placement.selected.installationId !== authenticatedPeerInstallId || placement.decision !== 'stolen') {
        continue;
      }

      const atomicClaim = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT id FROM compute_scheduler_config WHERE "organizationId" = ${orgId} FOR UPDATE`;
        const liveCfg = await tx.computeSchedulerConfig.findUnique({ where: { organizationId: orgId } });
        if (
          !liveCfg?.resourceSharingEnabled ||
          !liveCfg.workStealingEnabled ||
          !liveCfg.consumptionEnabled ||
          liveCfg.mode === 'disabled' ||
          liveCfg.configRevision !== cfg.configRevision
        ) {
          return null;
        }
        await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${candidate.id} FOR UPDATE`;
        const fresh = await tx.computeWorkload.findUnique({ where: { id: candidate.id } });
        if (!fresh || fresh.state !== 'queued' || fresh.claimVersion !== candidate.claimVersion || (fresh.executionInstallationId && fresh.executionInstallationId !== authenticatedPeerInstallId)) {
          return null;
        }
        await tx.computeWorkload.update({
          where: { id: candidate.id },
          data: {
            state: 'scheduling',
            executionInstallationId: authenticatedPeerInstallId,
            configRevisionAtClaim: liveCfg.configRevision,
            claimVersion: { increment: 1 },
          },
        });
        await tx.computeSchedulingDecision.create({ data: placement.decisionData });
        await tx.computeWorkloadEvent.create({
          data: {
            organizationId: orgId,
            workloadId: candidate.id,
            eventType: 'work_stolen',
            previousState: 'queued',
            nextState: 'scheduling',
            actorInstallationId: authenticatedPeerInstallId,
            detail: `Pending task atomically claimed by authenticated peer ${ctx.peer.displayName} after network-aware work stealing evaluation`,
          },
        });
        return {
          id: candidate.id,
          spec: { name: fresh.name, cpuMillicores: fresh.cpuMillicores, memoryBytes: Number(fresh.memoryBytes) },
        };
      });
      if (atomicClaim) claimed.push(atomicClaim);
    }

    for (const item of claimed) {
      this.bus.emit('compute.workload_stolen', {
        orgId,
        actor: currentActor(),
        workloadId: item.id,
        fromInstallationId: ctx.identity.installationId,
        toInstallationId: authenticatedPeerInstallId,
      });
      void this.executeRemoteAttempt(orgId, item.id, ctx.peer.id).catch(() => undefined);
    }
    return { claimed: claimed.map((c) => c.id) };
  }

  /**
   * Autonomous pull-based work stealing initiator.
   * When this node has idle verified contribution capacity and is healthy/normal,
   * poll authorized peers advertising queued excess work and request bounded pending tasks.
   */
  async attemptWorkStealing(orgId: string): Promise<{ stolenCount: number; attemptedPeers: number }> {
    if (this.stealing) return { stolenCount: 0, attemptedPeers: 0 };
    this.stealing = true;
    try {
      const cfg = await this.scheduler.ensureConfig(orgId);
      if (!cfg.resourceSharingEnabled || !cfg.workStealingEnabled) {
        return { stolenCount: 0, attemptedPeers: 0 };
      }

      const policy = await this.policyService.ensureLocalPolicy(orgId);
      if (!policy.enabled || policy.emergencyStopActive || policy.mode === 'disabled') {
        return { stolenCount: 0, attemptedPeers: 0 };
      }

      const overload = await this.scheduler.evaluateOverload(orgId, { recordTransition: false });
      if (overload.state !== 'normal' || overload.queuedCount > 0) {
        return { stolenCount: 0, attemptedPeers: 0 };
      }

      const localAdv = await this.policyService.refreshLocalSnapshot(orgId).catch(() => null);
      if (!localAdv || !localAdv.capacity.eligible) {
        return { stolenCount: 0, attemptedPeers: 0 };
      }
      const freeSlots = localAdv.capacity.maxConcurrentWorkloads - localAdv.capacity.activeWorkloadsCount;
      if (freeSlots <= 0 || localAdv.capacity.eligibleCpuMillicores < 100 || localAdv.capacity.eligibleMemoryBytes < 32 * 1024 * 1024) {
        return { stolenCount: 0, attemptedPeers: 0 };
      }
      const supportedRuntimes = localAdv.supportedRuntimes.filter((r) => r === 'docker');
      if (!supportedRuntimes.length) return { stolenCount: 0, attemptedPeers: 0 };

      const identity = await this.identityService.ensureIdentity(orgId);
      const peers = await this.prisma.connectPeer.findMany({
        where: { organizationId: orgId, trustStatus: 'trusted', availabilityStatus: 'online' },
        orderBy: { lastLatencyMs: 'asc' },
      });

      const nowMs = Date.now();
      let stolenCount = 0;
      let attemptedPeers = 0;

      for (const peer of peers) {
        if (!peer.outboundPermissions.includes('compute:assistance:request') && !peer.outboundPermissions.includes('compute:capacity:read')) {
          continue;
        }
        const cooldown = this.stealCooldownUntil.get(peer.peerInstallationId) ?? 0;
        if (cooldown > nowMs) continue;

        let queueInfo = this.syncPeer.getPeerQueueStatus(peer.peerInstallationId);
        if (!queueInfo) {
          const synced = await this.syncPeer.syncOne(identity, peer).catch(() => null);
          queueInfo = synced?.cooperationStatus
            ? {
                overloaded: synced.cooperationStatus.overloaded,
                stealableQueuedCount: synced.cooperationStatus.stealableQueuedCount,
                oldestQueueWaitSec: synced.cooperationStatus.oldestQueueWaitSec,
                updatedAtMs: Date.now(),
              }
            : null;
        }
        if (!queueInfo || (!queueInfo.overloaded && queueInfo.stealableQueuedCount <= 0)) {
          continue;
        }

        const linkMetrics = this.networkMonitor.getPeerMetrics(peer);
        if (linkMetrics.networkConfidence === 'unknown' || linkMetrics.networkConfidence === 'estimated') {
          await this.networkMonitor.maybeProbePeer(identity, peer).catch(() => undefined);
        }
        const net = this.networkMonitor.getPeerMetrics(peer);
        if (net.packetLossPct != null && net.packetLossPct > 25) {
          continue;
        }
        attemptedPeers++;
        try {
          const res = await this.peerClient.callTrustedPeer<{ claimed: string[] }>({
            identity,
            peer,
            method: 'POST',
            path: '/api/v1/connect/peer/compute/steal',
            body: {
              requestingInstallationId: identity.installationId,
              maxTasks: Math.min(2, freeSlots),
              availableCpuMillicores: localAdv.capacity.eligibleCpuMillicores,
              availableMemoryBytes: localAdv.capacity.eligibleMemoryBytes,
              availableStorageBytes: localAdv.capacity.eligibleStorageBytes,
              arch: localAdv.inventory.arch,
              supportedRuntimes,
            },
            timeoutMs: 6_000,
          });
          const count = res.data?.claimed?.length ?? 0;
          stolenCount += count;
          this.stealCooldownUntil.set(peer.peerInstallationId, Date.now() + (count > 0 ? 750 : 2500));
        } catch {
          this.stealCooldownUntil.set(peer.peerInstallationId, Date.now() + 5000);
        }
      }
      return { stolenCount, attemptedPeers };
    } finally {
      this.stealing = false;
    }
  }

  private async finalizeSuccess(
    orgId: string,
    workloadId: string,
    attemptId: string,
    res: {
      remoteBytes?: number;
      retrievalMs?: number;
      peerPrepMs?: number;
      exitCode: number;
      cleanupStatus: ComputeCleanupStatus;
      logs: string;
      outputFiles: ComputeWorkloadOutputArtifactView[];
      batchId: string | null;
      actorInstallationId: string;
    },
  ) {
    const now = new Date();
    const manifestNoData = res.outputFiles.map(({ relativePath, sha256, sizeBytes, storageRef }) => ({
      relativePath,
      sha256,
      sizeBytes,
      ...(storageRef ? { storageRef } : {}),
    }));

    const accepted = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${workloadId} FOR UPDATE`;
      const wl = await tx.computeWorkload.findUnique({ where: { id: workloadId, organizationId: orgId } });
      const att = await tx.computeExecutionAttempt.findUnique({ where: { id: attemptId, workloadId, organizationId: orgId } });
      if (!wl || !att) return false;
      if (att.fenced && !(res.remoteBytes != null && att.state === 'outcome_unknown' &&
          ['outcome_unknown', 'cancel_requested'].includes(wl.state))) return false;
      if (TERMINAL_STATES.has(wl.state as ComputeWorkloadState)) return false;
      if (wl.activeAttemptId !== attemptId) return false;
      if (wl.state === 'cancel_requested') {
        const failureReason = 'Execution finished before cancellation took effect. Results discarded.';
        await tx.computeExecutionAttempt.update({
          where: { id: attemptId },
          data: {
            state: 'cancelled', fenced: true, outcomeCertainty: 'known', exitCode: res.exitCode,
            cleanupStatus: res.cleanupStatus, logs: res.logs.slice(-8192), endedAt: now, failureReason,
          },
        });
        await tx.computeWorkload.update({
          where: { id: workloadId }, data: { state: 'cancelled', completedAt: now, failureReason },
        });
        return 'cancelled' as const;
      }

      await tx.computeExecutionAttempt.update({
        where: { id: attemptId },
        data: {
          state: 'completed',
          fenced: false,
          outcomeCertainty: 'known',
          exitCode: res.exitCode,
          cleanupStatus: res.cleanupStatus,
          logs: res.logs.slice(-8192),
          outputManifest: JSON.parse(JSON.stringify(manifestNoData)),
          endedAt: now,
        },
      });
      if (res.outputFiles.length > 0) {
        await tx.computeArtifact.createMany({
          data: res.outputFiles.map((f) => ({
            organizationId: orgId,
            workloadId,
            direction: 'output',
            relativePath: f.relativePath,
            sha256: f.sha256,
            sizeBytes: BigInt(f.sizeBytes),
            format: 'file',
            transferMode: f.dataBase64 != null ? 'inline' : 'stream',
            transferStatus: 'complete',
            bytesTransferred: res.remoteBytes == null ? 0n : BigInt(f.sizeBytes),
            storageRef: f.dataBase64 != null ? `inline:${f.dataBase64}` : (f.storageRef ?? null),
          })),
        });
      }
      await tx.computeWorkload.update({
        where: { id: workloadId },
        data: {
          state: 'completed',
          ...(res.remoteBytes == null ? {} : {
            bytesTransferred: { increment: BigInt(res.remoteBytes) },
            transferDurationMs: wl.transferDurationMs == null ? null : wl.transferDurationMs + (res.retrievalMs ?? 0),
            prepDurationMs: res.peerPrepMs,
          }),
          outputManifest: JSON.parse(JSON.stringify(manifestNoData)),
          resultSummary: {
            exitCode: res.exitCode,
            outputCount: res.outputFiles.length,
            totalOutputBytes: res.outputFiles.reduce((s, f) => s + f.sizeBytes, 0),
            outputsInline: res.outputFiles
              .filter((f) => f.dataBase64 != null && f.dataBase64.length <= 700_000)
              .map((f) => ({ relativePath: f.relativePath, sha256: f.sha256, dataBase64: f.dataBase64 })),
          },
          logsTail: res.logs.slice(-4096),
          failureReason: null,
          completedAt: now,
        },
      });
      await tx.computeWorkloadEvent.create({
        data: {
          organizationId: orgId,
          workloadId,
          attemptId,
          eventType: 'completed',
          previousState: 'running',
          nextState: 'completed',
          actorInstallationId: res.actorInstallationId,
          detail: `Workload completed with exit 0 and ${res.outputFiles.length} verified output(s)`,
        },
      });
      return true;
    });

    if (!accepted) {
      this.log.warn(`Ignored fenced or stale completion result for workload ${workloadId} attempt ${attemptId}`);
      return false;
    }

    await this.refreshBatchSummary(orgId, res.batchId);
    const doneRow = await this.prisma.computeWorkload.findUnique({
      where: { id: workloadId },
      select: { parentPlanId: true, _count: { select: { dependents: true } } },
    });
    if (res.batchId || doneRow?.parentPlanId || (doneRow?._count.dependents ?? 0) > 0) {
      void this.rebalance(orgId, { trigger: 'overload', refreshPeers: false, maxDispatch: 50 }).catch(() => undefined);
    }
    if (doneRow?.parentPlanId) {
      this.notifyPlanHooks(orgId, workloadId);
    }
    if (accepted === 'cancelled') return false;
    this.bus.emit('compute.workload_completed', {
      orgId,
      actor: currentActor(),
      workloadId,
      attemptId,
      status: 'completed',
      executionInstallationId: res.actorInstallationId,
    });
    return true;
  }

  private async markFinalWorkloadState(
    orgId: string,
    workloadId: string,
    attemptId: string | undefined,
    state: 'failed' | 'cancelled' | 'preempted' | 'outcome_unknown',
    reason: string,
    extra?: {
      cleanupStatus?: ComputeCleanupStatus;
      logs?: string;
      exitCode?: number | null;
      preempted?: boolean;
      allowRetry?: boolean;
      claimVersion?: number;
    },
  ) {
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${workloadId} AND "organizationId" = ${orgId} FOR UPDATE`;
      const wl = await tx.computeWorkload.findUnique({ where: { id: workloadId } });
      if (!wl || TERMINAL_STATES.has(wl.state as ComputeWorkloadState) ||
          wl.activeAttemptId !== (attemptId ?? null) ||
          (extra?.claimVersion != null && wl.claimVersion !== extra.claimVersion)) return null;

      const cancelled = wl.state === 'cancel_requested' && state !== 'outcome_unknown';
      const finalState = cancelled ? 'cancelled' : state;
      const retry = !cancelled && extra?.allowRetry && wl.hopCount === 0 && wl.retryCount < wl.maxRetries;
      if (attemptId) {
        await tx.computeExecutionAttempt.update({
          where: { id: attemptId },
          data: {
            state: finalState, fenced: true, failureReason: reason,
            outcomeCertainty: finalState === 'outcome_unknown' ? 'unknown' : 'known',
            exitCode: extra?.exitCode, cleanupStatus: extra?.cleanupStatus ?? 'partial',
            logs: extra?.logs?.slice(-8192), endedAt: finalState === 'outcome_unknown' ? null : now,
          },
        });
      }
      await tx.computeWorkload.update({
        where: { id: workloadId },
        data: {
          failureReason: reason,
          logsTail: extra?.logs?.slice(-4096),
          ...(retry ? {
            state: 'queued', retryCount: { increment: 1 }, executionInstallationId: null,
            activeAttemptId: null, claimVersion: { increment: 1 },
          } : {
            state: finalState, completedAt: finalState === 'outcome_unknown' ? null : now,
          }),
        },
      });
      if (retry && wl.parentPlanId && wl.partitionId) {
        await tx.computeWorkloadPartition.updateMany({
          where: { organizationId: orgId, planId: wl.parentPlanId, partitionId: wl.partitionId,
            childWorkloadId: workloadId, state: 'dispatched' },
          data: { claimVersion: { increment: 1 }, failureCount: { increment: 1 } },
        });
      }
      if (retry) {
        await tx.computeWorkloadEvent.create({
          data: {
            organizationId: orgId, workloadId, attemptId: attemptId ?? null,
            eventType: extra?.preempted ? 'preempted_retry' : 'retrying',
            previousState: wl.state, nextState: 'queued', actorInstallationId: wl.originInstallationId,
            detail: `${reason}; queued for retry #${wl.retryCount + 1}`,
          },
        });
      }
      return { wl, retry, finalState };
    });
    if (!result) return;
    const { wl, retry, finalState } = result;
    if (retry) {
      if (extra?.preempted && attemptId) {
        this.bus.emit('compute.workload_preempted', {
          orgId,
          actor: currentActor(),
          workloadId,
          attemptId,
          reason,
        });
      }
      void this.rebalance(orgId, {
        trigger: 'retry',
        targetWorkloadId: workloadId,
        refreshPeers: true,
      }).catch(() => undefined);
      return;
    }

    await this.refreshBatchSummary(orgId, wl.batchId);
    if (wl.parentPlanId && finalState !== 'outcome_unknown') this.notifyPlanHooks(orgId, workloadId);
    if (wl.batchId) {
      void this.rebalance(orgId, { trigger: 'overload', refreshPeers: false, maxDispatch: 50 }).catch(() => undefined);
    }
    if (finalState !== 'failed' && finalState !== 'preempted') return;
    this.bus.emit('compute.workload_completed', {
      orgId,
      actor: currentActor(),
      workloadId: wl.id,
      attemptId,
      status: 'failed',
    });
  }

  private async handleAttemptInterruption(
    orgId: string,
    wl: ComputeWorkload,
    reason: string,
    extra?: {
      attemptId?: string;
      preempted?: boolean;
      outcomeUnknown?: boolean;
      exitCode?: number | null;
      cleanupStatus?: ComputeCleanupStatus;
      logs?: string;
    },
  ) {
    const state = extra?.outcomeUnknown ? 'outcome_unknown' : extra?.preempted ? 'preempted' : 'failed';
    await this.markFinalWorkloadState(orgId, wl.id, extra?.attemptId, state, reason, {
      ...extra,
      claimVersion: wl.claimVersion,
      allowRetry: isWorkloadRetrySafe(wl) && (!extra?.attemptId || extra.cleanupStatus === 'verified' ||
        canRetryAfterUnknownOutcome(wl)) && (!extra?.outcomeUnknown || canRetryAfterUnknownOutcome(wl)),
    });
  }

  private async refreshBatchSummary(orgId: string, batchId: string | null): Promise<void> {
    if (!batchId) return;
    await this.prisma.$transaction(async tx => {
      // Acquire the batch lock before sampling. A slow earlier refresh cannot
      // overwrite a later completion with stale counts from another process.
      await tx.$executeRaw`SELECT id FROM compute_workload_batch WHERE id = ${batchId} AND "organizationId" = ${orgId} FOR UPDATE`;
      const groups = await tx.computeWorkload.groupBy({
        by: ['state'], where: { organizationId: orgId, batchId }, _count: { _all: true },
      });
      const counts = new Map(groups.map(group => [group.state, group._count._all]));
      const completed = counts.get('completed') ?? 0;
      const failed = (counts.get('failed') ?? 0) + (counts.get('preempted') ?? 0);
      const cancelled = counts.get('cancelled') ?? 0;
      const total = groups.reduce((sum, group) => sum + group._count._all, 0);
      const active = total - completed - failed - cancelled;
      const status = active ? 'running' : cancelled === total ? 'cancelled' :
        completed === total ? 'completed' : completed ? 'partial' : 'failed';
      await tx.computeWorkloadBatch.update({
        where: { id: batchId, organizationId: orgId },
        data: {
          completedTasks: completed, failedTasks: failed, cancelledTasks: cancelled,
          status, completedAt: active ? null : new Date(),
        },
      });
    });
  }

  private async upsertAssistanceSession(
    orgId: string,
    opts: {
      role: 'requester' | 'provider';
      localInstallationId: string;
      remoteInstallationId: string;
      peerId: string;
      tasksTransferredInc: number;
      cpuMillicores: number;
      memoryBytes: number;
      transferOverheadMs: number;
    },
  ) {
    const existing = await this.prisma.computeAssistanceSession.findFirst({
      where: {
        organizationId: orgId,
        role: opts.role,
        remoteInstallationId: opts.remoteInstallationId,
        state: 'active',
      },
    });
    if (existing) {
      return this.prisma.computeAssistanceSession.update({
        where: { id: existing.id },
        data: {
          tasksTransferred: { increment: opts.tasksTransferredInc },
          cpuMillicoresContributed: { increment: opts.cpuMillicores },
          memoryBytesContributed: { increment: BigInt(opts.memoryBytes) },
          transferOverheadMs: { increment: opts.transferOverheadMs },
        },
      });
    }
    return this.prisma.computeAssistanceSession.create({
      data: {
        organizationId: orgId,
        role: opts.role,
        localInstallationId: opts.localInstallationId,
        remoteInstallationId: opts.remoteInstallationId,
        peerId: opts.peerId,
        state: 'active',
        tasksTransferred: opts.tasksTransferredInc,
        cpuMillicoresContributed: opts.cpuMillicores,
        memoryBytesContributed: BigInt(opts.memoryBytes),
        transferOverheadMs: opts.transferOverheadMs,
      },
    });
  }
}
