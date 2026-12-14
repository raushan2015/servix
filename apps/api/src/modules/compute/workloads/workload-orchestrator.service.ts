import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { ComputeContributionPolicy, ComputeWorkload } from '@servix/database';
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
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';
import { mapWorkload } from '../shared/compute-phase4-mapper.js';
import { ComputePolicyService } from '../shared/compute-policy.service.js';
import { ComputeArtifactTransferService } from './artifact-transfer.service.js';
import {
  assertValidWorkloadTransition,
  canRetryAfterUnknownOutcome,
  isRemoteExecutionEligible,
  isWorkloadRetrySafe,
  validateAcyclicDependencyGraph,
  validateWorkloadDefinition,
} from './shared/workload-validator.js';

interface HostCollectResultsResponse {
  files: Array<{ relativePath: string; sha256: string; sizeBytes: number; dataBase64?: string; storageRef?: string }>;
}

const TERMINAL_STATES = new Set<ComputeWorkloadState>(['completed', 'failed', 'cancelled']);

@Injectable()
export class ComputeWorkloadOrchestratorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('ServixComputeWorkloads');
  private loopTimer?: NodeJS.Timeout;
  private balancing = false;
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
      void this.autonomousTick().catch(() => undefined);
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

    const danglingAttempts = await this.prisma.computeExecutionAttempt.findMany({
      where: {
        organizationId: orgId,
        state: { in: ['preparing', 'transferring', 'running', 'collecting_results'] },
      },
      include: { workload: true },
    });

    for (const attempt of danglingAttempts) {
      if (attempt.executionInstallationId === identity.installationId) {
        // Local execution interrupted by API restart: reconcile with host-agent reservation status
        const resv = attempt.reservationId
          ? await this.prisma.computeReservation.findUnique({ where: { id: attempt.reservationId }, include: { allocation: true } })
          : null;
        const stillLive = resv?.allocation && ['preparing', 'running', 'reconciling'].includes(resv.allocation.state);
        if (!stillLive) {
          await this.prisma.computeExecutionAttempt.update({
            where: { id: attempt.id },
            data: { state: 'failed', failureReason: 'Interrupted by API restart; allocation terminated', endedAt: new Date() },
          });
          await this.handleAttemptInterruption(orgId, attempt.workload, 'Host execution interrupted by restart');
        } else {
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
          data: { outcomeCertainty: 'unknown', state: 'outcome_unknown' },
        });
        await this.prisma.computeWorkload.update({
          where: { id: attempt.workloadId },
          data: { state: 'outcome_unknown', failureReason: 'Origin API restarted while remote execution was active' },
        });
      }
    }
  }

  async submitWorkload(
    orgId: string,
    ownerUserId: string,
    input: SubmitComputeWorkloadInput,
    opts?: {
      batchId?: string | null;
      deferDispatch?: boolean;
      parentPlanId?: string | null;
      partitionId?: string | null;
      adapterId?: string | null;
      adapterVersion?: string | null;
      operation?: string | null;
      isPartition?: boolean;
      partitionOrder?: number | null;
    },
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

    const workloadId = randomUUID();
    if (input.dependencyIds.length > 0) {
      const existingEdges = await this.prisma.computeWorkloadDependency.findMany({
        where: { organizationId: orgId },
        select: { workloadId: true, dependsOnWorkloadId: true },
      });
      validateAcyclicDependencyGraph(
        input.dependencyIds.map((dependsOnWorkloadId) => ({ workloadId, dependsOnWorkloadId })),
        existingEdges,
      );
    }

    const sealedEnv = input.env && Object.keys(input.env).length > 0 ? this.secrets.seal(JSON.stringify(input.env)) : null;
    const secretNames = Object.keys(input.env ?? {});
    const targetHint = input.targetInstallationId ?? null;

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.computeWorkload.create({
        data: {
          id: workloadId,
          organizationId: orgId,
          originInstallationId: identity.installationId,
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
        },
        include: { attempts: true, dependencies: { select: { dependsOnWorkloadId: true } } },
      });

      if (input.dependencyIds.length > 0) {
        await tx.computeWorkloadDependency.createMany({
          data: input.dependencyIds.map((dependsOnWorkloadId) => ({
            organizationId: orgId,
            workloadId: row.id,
            dependsOnWorkloadId,
          })),
        });
      }

      if (input.inputArtifacts.length > 0) {
        await tx.computeArtifact.createMany({
          data: input.inputArtifacts.map((a) => ({
            organizationId: orgId,
            workloadId: row.id,
            direction: 'input',
            relativePath: a.relativePath,
            sha256: a.sha256,
            sizeBytes: BigInt(a.dataBase64 ? Math.floor((a.dataBase64.length * 3) / 4) : (a.sizeBytes ?? 0)),
            format: a.format ?? 'file',
            transferMode: a.transferMode ?? 'inline',
            transferStatus: a.dataBase64 ? 'complete' : 'pending',
          })),
        });
      }

      await tx.computeWorkloadEvent.create({
        data: {
          organizationId: orgId,
          workloadId: row.id,
          eventType: 'submitted',
          previousState: null,
          nextState: 'queued',
          actorInstallationId: identity.installationId,
          detail: `Workload "${row.name}" queued (${row.category}, ${row.cpuMillicores}m CPU, ${Math.round(Number(row.memoryBytes) / 1048576)} MiB)`,
        },
      });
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
    const batch = await this.prisma.computeWorkloadBatch.create({
      data: {
        organizationId: orgId,
        originInstallationId: identity.installationId,
        ownerUserId,
        name: input.name,
        category: input.category,
        totalTasks: input.tasks.length,
        preserveOrder: input.preserveOrder,
        status: 'queued',
      },
    });

    const createdWorkloads: ComputeWorkloadView[] = [];
    for (let i = 0; i < input.tasks.length; i++) {
      const taskInput = input.tasks[i]!;
      const mergedDeps = [...taskInput.dependencyIds];
      if (input.preserveOrder && i > 0) {
        mergedDeps.push(createdWorkloads[i - 1]!.id);
      }
      const wl = await this.submitWorkload(
        orgId,
        ownerUserId,
        { ...taskInput, dependencyIds: mergedDeps, idempotencyKey: taskInput.idempotencyKey ?? `batch-${batch.id}-${i}` },
        { batchId: batch.id, deferDispatch: true },
      );
      createdWorkloads.push(wl);
    }

    this.bus.emit('compute.batch_submitted', {
      orgId,
      actor: currentActor(),
      batchId: batch.id,
      name: batch.name,
      totalTasks: batch.totalTasks,
    });

    void this.rebalance(orgId, { trigger: 'submission', refreshPeers: true, maxDispatch: Math.max(50, createdWorkloads.length) }).catch(() => undefined);
    return { batchId: batch.id, workloadIds: createdWorkloads.map((w) => w.id), totalTasks: createdWorkloads.length };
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
    if (this.balancing && !opts?.targetWorkloadId) {
      return { dispatchedLocal: 0, dispatchedRemote: 0, deferred: 0 };
    }
    this.balancing = true;
    try {
      const identity = await this.identityService.ensureIdentity(orgId);
      await this.resolveRemoteUnknownWorkloads(orgId).catch(() => undefined);
      const overload = await this.scheduler.evaluateOverload(orgId);
      const cfg = await this.scheduler.ensureConfig(orgId);

      const candidates = await this.prisma.computeWorkload.findMany({
        where: {
          organizationId: orgId,
          originInstallationId: identity.installationId,
          hopCount: 0,
          state: { in: ['queued', 'retrying'] },
          ...(opts?.targetWorkloadId ? { id: opts.targetWorkloadId } : {}),
        },
        include: {
          dependencies: { include: { dependsOnWorkload: { select: { id: true, state: true } } } },
        },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        take: opts?.maxDispatch ?? 16,
      });

      let dispatchedLocal = 0;
      let dispatchedRemote = 0;
      let deferred = 0;

      // Bound concurrent local execution slots cleanly so queue pressure can accumulate accurately for overload & stealing
      const maxLocalActive = Math.max(2, Number(process.env.SERVIX_COMPUTE_MAX_LOCAL_ACTIVE ?? 4));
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

      for (let i = 0; i < candidates.length; i++) {
        const wl = candidates[i]!;
        if (wl.state === 'retrying') {
          await this.prisma.computeWorkload.update({ where: { id: wl.id }, data: { state: 'queued' } });
        }

        // Check prerequisite DAG edges
        const failedDep = wl.dependencies.find((d) => ['failed', 'cancelled'].includes(d.dependsOnWorkload.state));
        if (failedDep) {
          await this.prisma.computeWorkload.update({
            where: { id: wl.id },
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
          wl.isPartition && targetId ? 'plan' : (opts?.trigger ?? (overload.state === 'overloaded' ? 'overload' : 'submission'));
        const placement = await this.scheduler.selectDestination({
          orgId,
          workload: view,
          targetInstallationId: targetId,
          trigger: effectiveTrigger,
          refreshPeers: i === 0 ? shouldRefreshPeers : false,
          inFlightByInstall,
        });

        if (!placement.selected) {
          deferred++;
          continue;
        }

        if (placement.selected.isLocal) {
          if (localActiveNow >= maxLocalActive) {
            deferred++;
            continue;
          }
          const claimed = await this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${wl.id} FOR UPDATE`;
            const fresh = await tx.computeWorkload.findUnique({ where: { id: wl.id } });
            if (!fresh || fresh.state !== 'queued') return false;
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
            if (!fresh || fresh.state !== 'queued') return false;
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

      return { dispatchedLocal, dispatchedRemote, deferred };
    } finally {
      this.balancing = false;
    }
  }

  /** Execute an isolated local workload via destination reservation + host-agent DockerWorkloadDriver. */
  async executeLocalAttempt(
    orgId: string,
    workloadId: string,
    opts?: { existingReservationId?: string; peerOriginInstallationId?: string },
  ): Promise<void> {
    if (this.inFlightExecutions.has(workloadId)) return;
    this.inFlightExecutions.add(workloadId);
    const identity = await this.identityService.ensureIdentity(orgId);
    let reservationId: string | undefined = opts?.existingReservationId;
    let allocationId: string | undefined;
    let attemptId: string | undefined;

    try {
      const wl = await this.prisma.computeWorkload.findUnique({ where: { id: workloadId } });
      if (!wl || wl.state === 'cancelled') return;
      if (wl.state === 'cancel_requested') {
        if (reservationId) {
          await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => undefined);
        }
        await this.markFinalWorkloadState(orgId, wl.id, undefined, 'cancelled', 'Cancelled prior to execution');
        return;
      }

      const isSelf = wl.hopCount === 0 && !opts?.existingReservationId;
      if (!reservationId) {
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
        const alloc = await tx.computeAllocation.create({
          data: {
            organizationId: orgId,
            reservationId: reservationId!,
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
          where: { id: wl.id },
          data: { activeAttemptId: attempt.id },
        });
        return { alloc, attempt };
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

      const leaseSecs = Math.min(600, Math.max(45, wl.maxDurationSec + 30));
      let leaseSeq = 1;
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
        leaseExpiresAt: Date.now() + leaseSecs * 1000,
        leaseSeq,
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
      if (!preStart || preStart.state === 'cancel_requested' || preStart.state === 'cancelled') {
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

      await this.hostAgent.post('/v1/compute/workloads/start', { allocationId });
      await this.prisma.computeAllocation.update({ where: { id: allocationId }, data: { state: 'running' } });
      await this.prisma.computeExecutionAttempt.update({ where: { id: attemptId }, data: { state: 'running' } });
      await this.prisma.computeWorkload.update({
        where: { id: wl.id },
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

        if (Date.now() - lastRenewMs > 20_000) {
          lastRenewMs = Date.now();
          const renewed = await this.renewReservation.execute(reservationId, { leaseSeconds: 120 }).catch(() => null);
          if (renewed) {
            leaseSeq += 1;
            await this.hostAgent.post('/v1/compute/workloads/renew-lease', {
              allocationId,
              leaseExpiresAt: Date.parse(renewed.expiresAt),
              leaseSeq,
            }).catch(() => undefined);
          }
        }

        try {
          const status = await this.hostAgent.get<{ allocationId: string; state: string; exitCode?: number }>(
            `/v1/compute/workloads/status?allocationId=${encodeURIComponent(allocationId)}`,
          );
          if (status.state === 'exited') {
            exitCode = status.exitCode ?? 0;
            break;
          }
          if (status.state === 'reconciling') {
            interruptedReason = 'Preempted or reclaimed by local host protection';
            break;
          }
        } catch {
          interruptedReason = 'Workload terminated by host protection or emergency stop';
          break;
        }
        await new Promise((r) => setTimeout(r, 200));
      }

      const { logs } = await this.hostAgent
        .get<{ logs: string }>(`/v1/compute/workloads/logs?allocationId=${encodeURIComponent(allocationId)}&tail=200`)
        .catch(() => ({ logs: '' }));

      let outputFiles: ComputeWorkloadOutputArtifactView[] = [];
      if (!interruptedReason && exitCode === 0) {
        await this.prisma.computeWorkload.update({ where: { id: wl.id }, data: { state: 'collecting_results' } });
        const collected = await this.hostAgent
          .post<HostCollectResultsResponse>('/v1/compute/workloads/collect-results', {
            allocationId,
            includeContent: true,
            maxBytes: wl.isPartition ? 512 * 1024 : 64 * 1024,
          })
          .catch(() => ({ files: [] }));
        outputFiles = collected.files;
      }

      const rel = await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => null);
      const cleanupStatus = (rel?.allocation?.cleanupStatus as ComputeCleanupStatus | undefined) ?? 'partial';

      const decls = (Array.isArray(wl.outputDeclarations) ? wl.outputDeclarations : []) as Array<{ relativePath: string; required?: boolean }>;
      const missingRequired = decls.filter((d) => d.required && !outputFiles.some((f) => f.relativePath === d.relativePath));

      if (interruptedReason) {
        const protection = await this.policyService.ensureLocalPolicy(orgId);
        const isCancel = interruptedReason.startsWith('Cancelled');
        if (isCancel) {
          await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'cancelled', interruptedReason, { cleanupStatus, logs });
        } else {
          const reason = protection.emergencyStopActive ? 'Emergency stop reclaimed host resources' : interruptedReason;
          await this.handleAttemptInterruption(orgId, wl, reason, { attemptId, preempted: true, cleanupStatus, logs });
        }
      } else if (exitCode !== 0 || missingRequired.length > 0) {
        const errMsg =
          missingRequired.length > 0
            ? `Missing required outputs: ${missingRequired.map((m) => m.relativePath).join(', ')}`
            : `Container exited with code ${exitCode ?? 'unknown'}`;
        await this.handleAttemptInterruption(orgId, wl, errMsg, { attemptId, exitCode, cleanupStatus, logs });
      } else {
        await this.finalizeSuccess(orgId, wl.id, attemptId, {
          exitCode: 0,
          cleanupStatus,
          logs,
          outputFiles,
          batchId: wl.batchId,
          actorInstallationId: identity.installationId,
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (reservationId) {
        await this.releaseReservation.executeInternal(reservationId, orgId).catch(() => undefined);
      }
      const wl = await this.prisma.computeWorkload.findUnique({ where: { id: workloadId } });
      if (wl && !TERMINAL_STATES.has(wl.state as ComputeWorkloadState)) {
        const pol = await this.policyService.ensureLocalPolicy(orgId).catch(() => null);
        const wasPreempted = Boolean(pol?.emergencyStopActive) || /emergency stop|protection/i.test(message);
        await this.handleAttemptInterruption(orgId, wl, message, { attemptId, preempted: wasPreempted });
      }
    } finally {
      this.inFlightExecutions.delete(workloadId);
    }
  }

  /** Offload and supervise execution on an authorized cooperative peer using sealed Connect transport. */
  async executeRemoteAttempt(orgId: string, workloadId: string, peerId: string): Promise<void> {
    if (this.inFlightExecutions.has(workloadId)) return;
    this.inFlightExecutions.add(workloadId);
    const identity = await this.identityService.ensureIdentity(orgId);
    let attemptId: string | undefined;
    let reservationId: string | undefined;
    let submittedToRemote = false;

    try {
      const [wl, peer, schedCfg] = await Promise.all([
        this.prisma.computeWorkload.findUnique({ where: { id: workloadId } }),
        this.prisma.connectPeer.findUnique({ where: { id: peerId } }),
        this.scheduler.ensureConfig(orgId),
      ]);
      if (!wl || !peer || peer.trustStatus !== 'trusted') {
        if (wl) await this.handleAttemptInterruption(orgId, wl, 'Selected peer is unavailable');
        return;
      }
      if (
        !schedCfg.resourceSharingEnabled ||
        (wl.configRevisionAtClaim != null && wl.configRevisionAtClaim !== schedCfg.configRevision)
      ) {
        await this.prisma.computeWorkload.update({
          where: { id: wl.id },
          data: { state: 'queued', executionInstallationId: null },
        });
        return;
      }

      const reserveStarted = Date.now();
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
        await this.prisma.computeWorkload.update({
          where: { id: wl.id },
          data: { state: 'queued', executionInstallationId: null },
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

      await this.prisma.computeWorkload.update({ where: { id: wl.id }, data: { state: 'transferring' } });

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
        await this.prisma.computeWorkload.update({ where: { id: wl.id }, data: { state: 'queued', executionInstallationId: null } });
        return;
      }

      const transferStart = Date.now();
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
        await this.prisma.computeWorkload.update({ where: { id: wl.id }, data: { state: 'queued', executionInstallationId: null } });
        return;
      }

      await this.prisma.computeWorkload.update({
        where: { id: wl.id },
        data: { activeAttemptId: attemptId },
      });

      await this.peerClient.callTrustedPeer({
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

      submittedToRemote = true;
      const transferOverheadMs = Date.now() - transferStart + (Date.now() - reserveStarted);
      const inputTransferredBytes = staged.inputs.reduce((sum, a) => {
        if (a.transferMode === 'cached') return sum;
        return sum + (a.sizeBytes ?? (a.dataBase64 ? Math.floor((a.dataBase64.length * 3) / 4) : 0));
      }, 0);

      await this.prisma.computeWorkload.update({
        where: { id: wl.id },
        data: {
          state: 'running',
          executionInstallationId: peer.peerInstallationId,
          startedAt: wl.startedAt ?? new Date(),
          bytesTransferred: BigInt(inputTransferredBytes),
          prepDurationMs: Math.max(1, transferOverheadMs),
        },
      });
      await this.prisma.computeExecutionAttempt.update({ where: { id: attemptId }, data: { state: 'running' } });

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
      let remoteOutcome: {
        state: ComputeWorkloadState;
        exitCode: number | null;
        logsTail: string | null;
        outputManifest: ComputeWorkloadOutputArtifactView[];
        failureReason: string | null;
      } | null = null;

      while (Date.now() < deadline) {
        const cur = await this.prisma.computeWorkload.findUnique({ where: { id: wl.id }, select: { state: true } });
        if (cur?.state === 'cancel_requested') {
          await this.peerClient.callTrustedPeer({
            identity,
            peer,
            method: 'POST',
            path: `/api/v1/connect/peer/compute/workloads/${wl.id}/cancel`,
            body: {},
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
          const st = await this.peerClient.callTrustedPeer<{
            state: ComputeWorkloadState;
            exitCode: number | null;
            logsTail: string | null;
            outputManifest: ComputeWorkloadOutputArtifactView[];
            failureReason: string | null;
          }>({
            identity,
            peer,
            method: 'POST',
            path: `/api/v1/connect/peer/compute/workloads/${wl.id}/status`,
            body: {},
            timeoutMs: 8_000,
          });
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
          await this.prisma.computeWorkload.update({
            where: { id: wl.id },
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
        await this.prisma.computeWorkload.update({
          where: { id: wl.id },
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
        const outputBytesTotal = (remoteOutcome.outputManifest ?? []).reduce((s, f) => s + (f.sizeBytes ?? 0), 0);
        await this.prisma.computeWorkload.update({
          where: { id: wl.id },
          data: { bytesTransferred: { increment: BigInt(outputBytesTotal) } },
        }).catch(() => undefined);
        await this.prisma.computeAssistanceSession.update({
          where: { id: session.id },
          data: { tasksCompleted: { increment: 1 } },
        }).catch(() => undefined);
        await this.finalizeSuccess(orgId, wl.id, attemptId, {
          exitCode: remoteOutcome.exitCode ?? 0,
          cleanupStatus: 'verified',
          logs: remoteOutcome.logsTail ?? '',
          outputFiles: remoteOutcome.outputManifest ?? [],
          batchId: wl.batchId,
          actorInstallationId: peer.peerInstallationId,
        });
      } else if (remoteOutcome.state === 'preempted') {
        await this.prisma.computeAssistanceSession.update({
          where: { id: session.id },
          data: { reclamationEvents: { increment: 1 } },
        }).catch(() => undefined);
        await this.handleAttemptInterruption(orgId, wl, remoteOutcome.failureReason ?? 'Preempted by destination protection', {
          attemptId,
          preempted: true,
          cleanupStatus: 'verified',
          logs: remoteOutcome.logsTail ?? '',
        });
      } else if (remoteOutcome.state === 'cancelled') {
        await this.markFinalWorkloadState(orgId, wl.id, attemptId, 'cancelled', remoteOutcome.failureReason ?? 'Cancelled');
      } else {
        await this.handleAttemptInterruption(orgId, wl, remoteOutcome.failureReason ?? 'Remote execution failed', {
          attemptId,
          exitCode: remoteOutcome.exitCode,
          cleanupStatus: 'verified',
          logs: remoteOutcome.logsTail ?? '',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const wl = await this.prisma.computeWorkload.findUnique({ where: { id: workloadId } });
      if (submittedToRemote && wl && attemptId) {
        await this.prisma.computeExecutionAttempt.update({
          where: { id: attemptId },
          data: { state: 'outcome_unknown', outcomeCertainty: 'unknown', failureReason: msg },
        }).catch(() => undefined);
        await this.prisma.computeWorkload.update({
          where: { id: wl.id },
          data: { state: 'outcome_unknown', failureReason: msg },
        }).catch(() => undefined);
      } else if (wl && !TERMINAL_STATES.has(wl.state as ComputeWorkloadState)) {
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
          await this.prisma.computeWorkload.update({
            where: { id: wl.id },
            data: { state: 'queued', executionInstallationId: null },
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

  /** Reconcile any origin workloads in `outcome_unknown` when peer connectivity returns. */
  async resolveRemoteUnknownWorkloads(orgId: string): Promise<number> {
    const unknown = await this.prisma.computeWorkload.findMany({
      where: { organizationId: orgId, state: 'outcome_unknown' },
      include: { attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 } },
      take: 10,
    });
    if (!unknown.length) return 0;

    const identity = await this.identityService.ensureIdentity(orgId);
    let resolved = 0;

    for (const wl of unknown) {
      const att = wl.attempts[0];
      if (!att || !att.peerId) continue;
      const peer = await this.prisma.connectPeer.findUnique({ where: { id: att.peerId } });
      if (!peer || peer.trustStatus !== 'trusted') continue;

      try {
        const st = await this.peerClient.callTrustedPeer<{
          state: ComputeWorkloadState;
          exitCode: number | null;
          logsTail: string | null;
          outputManifest: ComputeWorkloadOutputArtifactView[];
          failureReason: string | null;
        }>({
          identity,
          peer,
          method: 'POST',
          path: `/api/v1/connect/peer/compute/workloads/${wl.id}/status`,
          body: {},
          timeoutMs: 6_000,
        });
        if (!st.data) continue;
        if (st.data.state === 'completed') {
          await this.prisma.computeExecutionAttempt.update({ where: { id: att.id }, data: { fenced: false, outcomeCertainty: 'known' } });
          await this.finalizeSuccess(orgId, wl.id, att.id, {
            exitCode: st.data.exitCode ?? 0,
            cleanupStatus: 'verified',
            logs: st.data.logsTail ?? '',
            outputFiles: st.data.outputManifest ?? [],
            batchId: wl.batchId,
            actorInstallationId: peer.peerInstallationId,
          });
          resolved++;
        } else if (st.data.state === 'preempted') {
          await this.handleAttemptInterruption(orgId, wl, st.data.failureReason ?? 'Preempted remotely', {
            attemptId: att.id,
            preempted: true,
            outcomeUnknown: !canRetryAfterUnknownOutcome(wl),
            cleanupStatus: 'verified',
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
    }
    return resolved;
  }

  /** Destination handler for authenticated incoming cooperative peer workload submissions. */
  async handleIncomingPeerWorkload(ctx: AuthenticatedPeerContext, input: PeerSubmitWorkloadInput): Promise<{ accepted: true; workloadId: string }> {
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
    const activeFromPeer = await this.prisma.computeWorkload.count({
      where: {
        organizationId: orgId,
        remoteOriginPeerInstallationId: ctx.peer.peerInstallationId,
        state: { in: ['preparing', 'running', 'collecting_results'] },
      },
    });
    if (activeFromPeer >= cfg.maxInboundPerPeer) {
      throw conflict('PEER_WORKLOAD_QUOTA_EXCEEDED', `Peer reached max concurrent inbound quota (${cfg.maxInboundPerPeer})`);
    }

    const sealedEnv = input.spec.env && Object.keys(input.spec.env).length > 0 ? this.secrets.seal(JSON.stringify(input.spec.env)) : null;

    await this.prisma.$transaction(async (tx) => {
      const resv = await lockReservation(tx, input.reservationId, orgId);
      if (!resv) throw notFound('Reservation');
      if (resv.requestingInstallationId !== ctx.peer.peerInstallationId) {
        throw problem(403, 'RESERVATION_OWNERSHIP_DENIED', 'Reservation belongs to a different requesting installation');
      }
      if (resv.state !== 'accepted' || resv.expiresAt <= new Date()) {
        throw conflict('RESERVATION_NOT_READY', `Reservation state "${resv.state}" cannot start workload`);
      }

      await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${input.workloadId} FOR UPDATE`;
      const existing = await tx.computeWorkload.findUnique({ where: { id: input.workloadId } });
      if (existing) {
        if (['completed', 'cancelled', 'preparing', 'transferring', 'running', 'collecting_results'].includes(existing.state)) {
          throw conflict('WORKLOAD_ALREADY_EXECUTED', `Replay denied: workload is already in state "${existing.state}"`);
        }
        if (existing.state !== 'preempted' && existing.state !== 'failed') {
          throw conflict('WORKLOAD_STATE_INVALID', `Cannot restart workload in state "${existing.state}"`);
        }
        if (existing.remoteOriginPeerInstallationId && existing.remoteOriginPeerInstallationId !== ctx.peer.peerInstallationId) {
          throw problem(403, 'WORKLOAD_OWNERSHIP_DENIED', 'Workload belongs to another peer');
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
            secretNames: input.spec.secretNames,
            queuedAt: new Date(),
          },
        });
      }
    });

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
      peerOriginInstallationId: ctx.peer.peerInstallationId,
    }).catch((e) => this.log.error(`Inbound peer workload error for ${input.workloadId}: ${String(e)}`));

    return { accepted: true, workloadId: input.workloadId };
  }

  async handlePeerWorkloadStatus(ctx: AuthenticatedPeerContext, workloadId: string) {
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
      att?.allocationId &&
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
    const manifest = (Array.isArray(freshWl.outputManifest) ? freshWl.outputManifest : []) as unknown as ComputeWorkloadOutputArtifactView[];
    const inlineOutputs = ((freshWl.resultSummary as Record<string, unknown> | null)?.outputsInline ?? []) as Array<{
      relativePath: string;
      dataBase64?: string;
    }>;
    const inlineMap = new Map(inlineOutputs.map((o) => [o.relativePath, o.dataBase64]));
    return {
      workloadId: freshWl.id,
      state: freshWl.state as ComputeWorkloadState,
      exitCode: freshAtt?.exitCode ?? null,
      logsTail: freshWl.logsTail,
      outputManifest: manifest.map((m) => (inlineMap.has(m.relativePath) ? { ...m, dataBase64: inlineMap.get(m.relativePath) } : m)),
      failureReason: freshWl.failureReason,
    };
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
        status = await this.hostAgent.get<{ state: string; exitCode?: number }>(
          `/v1/compute/workloads/status?allocationId=${encodeURIComponent(att.allocationId)}`,
        );
      } catch {
        if (att.reservationId) {
          await this.releaseReservation.executeInternal(att.reservationId, orgId).catch(() => undefined);
        }
        await this.markFinalWorkloadState(orgId, wl.id, att.id, 'failed', 'Host container missing or unreachable after API restart');
        return;
      }

      if (status.state === 'running' || status.state === 'starting') {
        return;
      }
      if (status.state === 'preparing' || status.state === 'prepared' || status.state === 'preparing_env') {
        await this.hostAgent.post('/v1/compute/workloads/terminate', { allocationId: att.allocationId }).catch(() => undefined);
        const relPrep = att.reservationId ? await this.releaseReservation.executeInternal(att.reservationId, orgId).catch(() => null) : null;
        const cleanupPrep = (relPrep?.allocation?.cleanupStatus as ComputeCleanupStatus | undefined) ?? 'verified';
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
      if (status.state === 'exited' && (status.exitCode ?? 0) === 0) {
        const collected = await this.hostAgent
          .post<HostCollectResultsResponse>('/v1/compute/workloads/collect-results', {
            allocationId: att.allocationId,
            includeContent: true,
            maxBytes: 64 * 1024,
          })
          .catch(() => ({ files: [] }));
        outputFiles = collected.files;
      }

      const rel = att.reservationId ? await this.releaseReservation.executeInternal(att.reservationId, orgId).catch(() => null) : null;
      const cleanupStatus = (rel?.allocation?.cleanupStatus as ComputeCleanupStatus | undefined) ?? 'verified';

      if (status.state === 'exited' && (status.exitCode ?? 0) === 0) {
        await this.finalizeSuccess(orgId, wl.id, att.id, {
          exitCode: 0,
          cleanupStatus,
          logs,
          outputFiles,
          batchId: wl.batchId,
          actorInstallationId: identity.installationId,
        });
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

  async cancelWorkload(orgId: string, workloadId: string, opts?: { peerOriginInstallationId?: string }): Promise<ComputeWorkloadView> {
    const identity = await this.identityService.ensureIdentity(orgId);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_workload WHERE id = ${workloadId} AND "organizationId" = ${orgId} FOR UPDATE`;
      const wl = await tx.computeWorkload.findUnique({ where: { id: workloadId, organizationId: orgId } });
      if (!wl) throw notFound('Workload');
      if (opts?.peerOriginInstallationId && wl.remoteOriginPeerInstallationId !== opts.peerOriginInstallationId) {
        throw problem(403, 'WORKLOAD_OWNERSHIP_DENIED', 'Peer cannot cancel another peer workload');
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
    if (!cfg.resourceSharingEnabled || !cfg.workStealingEnabled || !cfg.consumptionEnabled || cfg.mode === 'disabled') {
      return { claimed: [] };
    }
    if (input.expectedConfigRevision != null && input.expectedConfigRevision !== cfg.configRevision) {
      return { claimed: [] };
    }
    if (cfg.allowedProviders.length > 0 && !cfg.allowedProviders.includes(authenticatedPeerInstallId)) {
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
        persistDecision: true,
      });
      if (!placement.selected || placement.selected.installationId !== authenticatedPeerInstallId || placement.decision !== 'stolen') {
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
        if (!fresh || fresh.state !== 'queued' || (fresh.executionInstallationId && fresh.executionInstallationId !== authenticatedPeerInstallId)) {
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
      const [wl, att] = await Promise.all([
        tx.computeWorkload.findUnique({ where: { id: workloadId } }),
        tx.computeExecutionAttempt.findUnique({ where: { id: attemptId } }),
      ]);
      if (!wl || !att || att.fenced) return false;
      if (TERMINAL_STATES.has(wl.state as ComputeWorkloadState)) return false;
      if (wl.activeAttemptId && wl.activeAttemptId !== attemptId) return false;

      await tx.computeExecutionAttempt.update({
        where: { id: attemptId },
        data: {
          state: 'completed',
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
            transferMode: f.dataBase64 ? 'inline' : 'stream',
            transferStatus: 'complete',
            bytesTransferred: BigInt(f.sizeBytes),
            storageRef: f.dataBase64 ? `inline:${f.dataBase64}` : (f.storageRef ?? null),
          })),
        });
      }
      await tx.computeWorkload.update({
        where: { id: workloadId },
        data: {
          state: 'completed',
          outputManifest: JSON.parse(JSON.stringify(manifestNoData)),
          resultSummary: {
            exitCode: res.exitCode,
            outputCount: res.outputFiles.length,
            totalOutputBytes: res.outputFiles.reduce((s, f) => s + f.sizeBytes, 0),
            outputsInline: res.outputFiles
              .filter((f) => f.dataBase64 && f.dataBase64.length <= 700_000)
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
      return;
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
    this.bus.emit('compute.workload_completed', {
      orgId,
      actor: currentActor(),
      workloadId,
      attemptId,
      status: 'completed',
      executionInstallationId: res.actorInstallationId,
    });
  }

  private async markFinalWorkloadState(
    orgId: string,
    workloadId: string,
    attemptId: string | undefined,
    state: 'failed' | 'cancelled' | 'preempted' | 'outcome_unknown',
    reason: string,
    extra?: { cleanupStatus?: ComputeCleanupStatus; logs?: string },
  ) {
    const now = new Date();
    if (attemptId) {
      await this.prisma.computeExecutionAttempt.update({
        where: { id: attemptId },
        data: {
          state: state === 'outcome_unknown' ? 'failed' : state,
          fenced: true,
          failureReason: reason,
          cleanupStatus: extra?.cleanupStatus ?? 'verified',
          logs: extra?.logs?.slice(-8192) ?? undefined,
          endedAt: now,
        },
      }).catch(() => undefined);
    }
    const wl = await this.prisma.computeWorkload.update({
      where: { id: workloadId },
      data: {
        state,
        failureReason: reason,
        logsTail: extra?.logs?.slice(-4096) ?? undefined,
        completedAt: state === 'outcome_unknown' ? null : now,
      },
    });
    await this.refreshBatchSummary(orgId, wl.batchId);
    if (wl.parentPlanId && state !== 'outcome_unknown') {
      this.notifyPlanHooks(orgId, workloadId);
    }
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
    const now = new Date();
    if (extra?.attemptId) {
      await this.prisma.computeExecutionAttempt.update({
        where: { id: extra.attemptId },
        data: {
          state: extra.preempted ? 'preempted' : 'failed',
          fenced: true,
          exitCode: extra.exitCode ?? null,
          cleanupStatus: extra.cleanupStatus ?? 'verified',
          logs: extra.logs?.slice(-8192) ?? undefined,
          failureReason: reason,
          endedAt: now,
        },
      }).catch(() => undefined);
    }

    const retrySafe = isWorkloadRetrySafe(wl) && (!extra?.outcomeUnknown || canRetryAfterUnknownOutcome(wl));
    const canRetry =
      wl.hopCount === 0 &&
      wl.retryCount < wl.maxRetries &&
      retrySafe;

    if (canRetry) {
      await this.prisma.computeWorkload.update({
        where: { id: wl.id },
        data: {
          state: 'queued',
          retryCount: { increment: 1 },
          executionInstallationId: null,
          activeAttemptId: null,
          claimVersion: { increment: 1 },
          failureReason: reason,
          logsTail: extra?.logs?.slice(-4096) ?? undefined,
        },
      });
      await this.prisma.computeWorkloadEvent.create({
        data: {
          organizationId: orgId,
          workloadId: wl.id,
          attemptId: extra?.attemptId ?? null,
          eventType: extra?.preempted ? 'preempted_retry' : 'retrying',
          previousState: wl.state,
          nextState: 'queued',
          actorInstallationId: wl.originInstallationId,
          detail: `${reason}; queued for retry #${wl.retryCount + 1}`,
        },
      });
      if (extra?.preempted && extra.attemptId) {
        this.bus.emit('compute.workload_preempted', {
          orgId,
          actor: currentActor(),
          workloadId: wl.id,
          attemptId: extra.attemptId,
          reason,
        });
      }
      void this.rebalance(orgId, {
        trigger: 'retry',
        targetWorkloadId: wl.id,
        refreshPeers: true,
      }).catch(() => undefined);
      return;
    }

    const finalState = extra?.outcomeUnknown
      ? 'outcome_unknown'
      : extra?.preempted
        ? 'preempted'
        : 'failed';
    await this.markFinalWorkloadState(orgId, wl.id, undefined, finalState, reason, extra);
    if (wl.batchId) {
      void this.rebalance(orgId, { trigger: 'overload', refreshPeers: false, maxDispatch: 50 }).catch(() => undefined);
    }
    this.bus.emit('compute.workload_completed', {
      orgId,
      actor: currentActor(),
      workloadId: wl.id,
      attemptId: extra?.attemptId,
      status: 'failed',
    });
  }

  private async refreshBatchSummary(orgId: string, batchId: string | null): Promise<void> {
    if (!batchId) return;
    const rows = await this.prisma.computeWorkload.findMany({
      where: { organizationId: orgId, batchId },
      select: { state: true },
    });
    const completed = rows.filter((r) => r.state === 'completed').length;
    const failed = rows.filter((r) => r.state === 'failed' || r.state === 'outcome_unknown').length;
    const cancelled = rows.filter((r) => r.state === 'cancelled').length;
    const active = rows.length - completed - failed - cancelled;
    const status =
      active > 0
        ? 'running'
        : cancelled === rows.length
          ? 'cancelled'
          : failed === 0 && cancelled === 0
            ? 'completed'
            : completed > 0
              ? 'partial'
              : 'failed';
    await this.prisma.computeWorkloadBatch.update({
      where: { id: batchId },
      data: {
        completedTasks: completed,
        failedTasks: failed,
        cancelledTasks: cancelled,
        status,
        completedAt: active === 0 ? new Date() : null,
      },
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
