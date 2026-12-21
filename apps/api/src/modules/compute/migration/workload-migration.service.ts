// Author: RAUSHAN KUMAR CHAUDHARY
import { canConsumeRemote } from '../scheduler/shared/remote-consumption.js';
import type { ComputeMigration } from '@servix/database';
import { Injectable } from '@nestjs/common';
import {
  SUPPORTED_COMPUTE_MIGRATION_STRATEGIES,
  SUPPORTED_COMPUTE_MIGRATION_TARGET_KINDS,
  type ComputeMigrationCompatibilityReport,
  type ComputeMigrationDryRunView,
  type ComputeMigrationState,
  type ComputeMigrationStrategy,
  type ComputeMigrationTargetKind,
  type ComputeMigrationView,
} from '@servix/types';
import { ContainerMoveService } from './container-move.service.js';
import { ContainerReceiverService, storageForMove } from './container-receiver.service.js';
import type { ContainerTransfer, PlanComputeMigrationInput } from '@servix/validation';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { badRequest, conflict, notFound, problem } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { ENV, type Env } from '../../../config/env.js';
import { Inject } from '@nestjs/common';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import type { AuthenticatedPeerContext } from '../../connect/shared/peer-auth.guard.js';
import { PeerClientService } from '../../connect/shared/peer-client.service.js';
import { GetComputePoolQuery } from '../capacity/queries/get-pool.query.js';
import { ComputeNetworkMonitorService } from '../scheduler/network-monitor.service.js';
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';
import { ComputeWorkloadOrchestratorService } from '../workloads/workload-orchestrator.service.js';
import { ComputeServiceReplicationService } from '../services/service-replication.service.js';

@Injectable()
export class ComputeWorkloadMigrationService {
  private readonly secrets: SecretBox;

  constructor(
    @Inject(ENV) env: Env,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly poolQuery: GetComputePoolQuery,
    private readonly scheduler: ComputeSchedulerService,
    private readonly networkMonitor: ComputeNetworkMonitorService,
    private readonly orchestrator: ComputeWorkloadOrchestratorService,
    private readonly serviceReplication: ComputeServiceReplicationService,
    private readonly peerClient: PeerClientService,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
    private readonly containers: ContainerMoveService,
    private readonly receiver: ContainerReceiverService,
  ) {
    this.secrets = new SecretBox(env);
  }

  onModuleInit() {
    this.orchestrator.registerPeriodicTickHook(orgId => this.reconcileInterrupted(orgId));
  }

  private async reconcileInterrupted(orgId: string) {
    const now = Date.now();
    const interrupted = await this.prisma.computeMigration.findMany({
      where: { organizationId: orgId, OR: [
        { updatedAt: { lt: new Date(now - 300_000) },
          state: { in: ['reserving', 'transferring', 'verifying_destination', 'switching', 'cleanup_source'] } },
        { updatedAt: { lt: new Date(now - 30_000) }, state: { in: ['rollback_pending', 'cancel_pending'] } },
      ] },
      orderBy: { updatedAt: 'asc' }, take: 20,
    });
    for (const row of interrupted) {
      if (row.state !== 'rollback_pending' && row.state !== 'cancel_pending') {
        await this.failMigration(row, 'Migration controller interrupted');
        continue;
      }
      // One controller retries each cleanup. The timestamp also backs off after a lost reply.
      const claimed = await this.prisma.computeMigration.updateMany({
        where: { id: row.id, organizationId: orgId, state: row.state, updatedAt: row.updatedAt },
        data: { updatedAt: new Date() },
      });
      if (claimed.count) await this.finishCleanup(row, row.state);
    }
  }

  private async finishCleanup(row: ComputeMigration, pending: 'rollback_pending' | 'cancel_pending') {
    if (!await this.cleanupReplacement(row.organizationId, row)) return pending;
    const state = pending === 'rollback_pending' ? 'rolled_back' : 'cancelled';
    const finished = await this.prisma.computeMigration.updateMany({
      where: { id: row.id, organizationId: row.organizationId, state: pending },
      data: { state, completedAt: new Date() },
    });
    if (finished.count) this.bus.emit('compute.migration_completed', {
      orgId: row.organizationId, actor: currentActor(), migrationId: row.id, strategy: row.strategy,
      state, durationMs: row.startedAt ? Date.now() - row.startedAt.getTime() : null,
    });
    return state;
  }

  private async cleanupReplacement(orgId: string, row: {
    id: string; organizationId: string; peerId: string | null;
    targetKind: string; targetId: string; newWorkloadId: string | null;
    reservationId: string | null; destinationInstallationId: string;
  }) {
    try {
      if (row.targetKind === 'container') return await this.containers.abort(row);
      if (row.newWorkloadId) {
        const workload = await this.orchestrator.cancelWorkload(orgId, row.newWorkloadId);
        return ['cancelled', 'failed', 'completed'].includes(workload.state) &&
          Array.isArray(workload.attempts) && workload.attempts.every(a => !a.reservationId || a.cleanupStatus === 'verified');
      }
      if (row.targetKind === 'service' && row.reservationId) {
        const replica = await this.prisma.computeServiceReplica.findFirstOrThrow({
          where: { organizationId: orgId, serviceId: row.targetId, isLocal: false,
            installationId: row.destinationInstallationId, reservationId: row.reservationId },
        });
        await this.serviceReplication.drainAndStopReplica(orgId, replica.id, 'reclaim');
      }
      return true;
    } catch {
      return false;
    }
  }

  private async failMigration(row: ComputeMigration, reason: string): Promise<ComputeMigrationState | null> {
    const { id, organizationId, state, updatedAt } = row;
    const preSwitch = ['reserving', 'transferring', 'verifying_destination'].includes(state);
    if (!preSwitch && !['switching', 'cleanup_source'].includes(state)) return null;
    // Fence a late switch BEFORE sending any cancellation. A lost commit
    // acknowledgement must never let the old controller destroy the new owner.
    const claimed = await this.prisma.computeMigration.updateMany({
      where: { id, organizationId, state, updatedAt },
      data: preSwitch
        ? { state: 'rollback_pending', completedAt: null, error: reason }
        : { state: 'failed', completedAt: new Date(), error: reason + ' | Ownership switched, verify source cleanup' },
    });
    if (!claimed.count) return null;
    return preSwitch ? this.finishCleanup(row, 'rollback_pending') : 'failed';
  }

  /**
   * Perform destination preflight & strategy compatibility assessment without creating reservations
   * or altering running source state.
   */
  async dryRunMigration(orgId: string, input: PlanComputeMigrationInput): Promise<ComputeMigrationDryRunView> {
    const [cfg, identity, peer, pool] = await Promise.all([
      this.scheduler.ensureConfig(orgId),
      this.identityService.ensureIdentity(orgId),
      this.prisma.connectPeer.findFirst({ where: { id: input.destinationPeerId, organizationId: orgId } }),
      this.poolQuery.runForOrg(orgId, { refreshPeers: true }),
    ]);

    if (!peer || peer.trustStatus !== 'trusted') {
      throw notFound('Trusted destination peer');
    }

    const destNode = pool.nodes.find((n) => n.installationId === peer.peerInstallationId);
    const localNode = pool.nodes.find((n) => n.isLocal);
    const reasons: string[] = [];
    const prerequisites: Record<string, boolean> = {
      resourceSharingEnabled: cfg.resourceSharingEnabled,
      migrationEnabled: cfg.migrationEnabled,
      destinationAllowed: canConsumeRemote(cfg, peer.peerInstallationId, false),
      peerOnline: Boolean(destNode && destNode.connectionState === 'online' && !destNode.stale),
      destinationContributing: Boolean(destNode?.contributionEnabled && destNode.capacity?.eligible),
      destinationProtectedOk: Boolean(destNode && ['normal', 'recovering'].includes(destNode.protectionState)),
    };

    if (!cfg.resourceSharingEnabled) reasons.push('Master resource sharing switch is OFF');
    if (!cfg.migrationEnabled) reasons.push('Workload migration sub-control is OFF');
    if (!prerequisites.destinationAllowed) reasons.push('Origin policy does not permit using this destination');
    if (!prerequisites.peerOnline) reasons.push('Destination peer is offline or stale');
    if (!prerequisites.destinationContributing) reasons.push('Destination peer is not contributing eligible capacity');
    if (!prerequisites.destinationProtectedOk) reasons.push('Destination node protection state blocks new migrations');

    const isStrategySupported = (SUPPORTED_COMPUTE_MIGRATION_STRATEGIES as readonly string[]).includes(input.strategy);
    const isTargetSupported = (SUPPORTED_COMPUTE_MIGRATION_TARGET_KINDS as readonly string[]).includes(input.targetKind);
    prerequisites.strategyImplemented = isStrategySupported && isTargetSupported;
    if (!isStrategySupported) {
      reasons.push(
        `Strategy "${input.strategy}" is disabled in this release (only verified restart_relocation is supported; CRIU checkpoint and VM live/cold migration paths are incomplete)`,
      );
    }
    if (!isTargetSupported) {
      reasons.push(
        `Target kind "${input.targetKind}" cannot be automatically migrated in this release (only restartable workloads, stateless services and portable Docker containers support restart_relocation)`,
      );
    }
    if (input.live) {
      prerequisites.liveMigrationSupported = false;
      reasons.push('Live process/container/VM memory migration is unsupported in this release');
    }

    let requiredCpu = 500;
    let requiredMem = 128 * 1024 * 1024;
    let requiredStorage = 32 * 1024 * 1024;
    let estTransferBytes = 4096;
    let targetCompatible = isStrategySupported && isTargetSupported && !input.live;
    const liveSupported = false;

    if (input.targetKind === 'workload') {
      const wl = await this.prisma.computeWorkload.findFirst({ where: { id: input.targetId, organizationId: orgId } });
      if (!wl) throw notFound('Source workload');
      requiredCpu = wl.cpuMillicores;
      requiredMem = Number(wl.memoryBytes);
      requiredStorage = Number(wl.storageBytes);
      const artifactList = Array.isArray(wl.inputArtifacts) ? wl.inputArtifacts : [];
      const declaredArtifactBytes = artifactList.reduce<number>(
        (sum, item) => sum + Number((item as { sizeBytes?: number })?.sizeBytes ?? 0),
        0,
      );
      estTransferBytes = declaredArtifactBytes;
      prerequisites.sourceStateRelocatable = wl.state === 'running' && wl.hopCount === 0 &&
        wl.executionInstallationId === identity.installationId && !wl.parentPlanId && !wl.batchId;
      prerequisites.runtimeSupported = Boolean(destNode?.inventory?.capabilities.dockerIsolationSupported && wl.runtime === 'docker');
      prerequisites.archCompatible = !wl.requiredArch || destNode?.inventory?.arch === wl.requiredArch;
      prerequisites.allowedDestination = !wl.allowedDestinations.length || wl.allowedDestinations.includes(peer.peerInstallationId);
      if (!prerequisites.sourceStateRelocatable) {
        targetCompatible = false;
        reasons.push(`Source workload state "${wl.state}" cannot be relocated`);
      }
      if (!prerequisites.runtimeSupported) {
        targetCompatible = false;
        reasons.push(`Destination does not support runtime "${wl.runtime}"`);
      }
      if (!prerequisites.archCompatible) {
        targetCompatible = false;
        reasons.push(`Architecture mismatch (needs ${wl.requiredArch})`);
      }
      if (!prerequisites.allowedDestination) {
        targetCompatible = false;
        reasons.push('Destination excluded by workload allowedDestinations');
      }

      if (input.strategy === 'restart_relocation') {
        const restartOk = wl.capabilities.includes('restartable') && wl.capabilities.includes('remotely_executable') &&
          !wl.capabilities.includes('local_only') && wl.dataLocality !== 'strict_local' &&
          wl.stateOwnership === 'shared_stateless' && wl.duplicateExecutionTolerant &&
          (wl.sideEffects === 'none' || (wl.sideEffects === 'idempotent' && wl.idempotent));
        prerequisites.restartableWorkload = restartOk;
        if (!restartOk) {
          targetCompatible = false;
          reasons.push('Relocation requires restartable, remotely executable, duplicate-tolerant stateless work with safe side effects and movable data');
        }
      } else if (input.strategy === 'checkpoint_relocation') {
        const criuBoth = Boolean(localNode?.inventory?.capabilities.criuAvailable && destNode?.inventory?.capabilities.criuAvailable);
        const ckptOk = wl.checkpointSupport !== 'none';
        prerequisites.criuAvailable = criuBoth;
        prerequisites.checkpointSupportedByWorkload = ckptOk;
        targetCompatible = false;
        if (!criuBoth) {
          reasons.push('CRIU checkpoint/restore is not installed on source or destination host');
        }
        if (!ckptOk) {
          reasons.push('Workload does not declare checkpointSupport');
        }
      } else {
        targetCompatible = false;
        reasons.push(`Strategy "${input.strategy}" is not valid for targetKind="workload"`);
      }
    } else if (input.targetKind === 'service') {
      const svc = await this.prisma.computeRegisteredService.findFirst({
        where: { id: input.targetId, organizationId: orgId }, include: { replicas: true },
      });
      if (!svc) throw notFound('Registered compute service');
      requiredCpu = svc.cpuMillicores;
      requiredMem = Number(svc.memoryBytes);
      estTransferBytes = 0;
      const stateless = svc.stateOwnership === 'shared_stateless';
      const active = svc.replicas.filter((r) => ['healthy', 'starting', 'degraded'].includes(r.state));
      const local = active.filter((r) => r.isLocal);
      if (!cfg.serviceReplicationEnabled || !svc.enabled || local.length !== 1 || local[0]?.state !== 'healthy' ||
          active.length >= svc.maxReplicas || active.some((r) => r.state !== 'healthy') || active.length < svc.minReplicas) {
        targetCompatible = false;
        reasons.push('Service relocation requires enabled replication, one healthy local source, a healthy minimum and a spare replica slot');
      }
      prerequisites.statelessService = stateless;
      prerequisites.allowedDestination = !svc.allowedDestinations.length || svc.allowedDestinations.includes(peer.peerInstallationId);
      if (!stateless) {
        targetCompatible = false;
        reasons.push('Only explicitly stateless services can relocate');
      }
      if (!prerequisites.allowedDestination) {
        targetCompatible = false;
        reasons.push('Destination excluded by service allowedDestinations');
      }
      if (input.strategy !== 'restart_relocation') {
        targetCompatible = false;
        reasons.push('Services relocate via restart_relocation');
      }
    } else if (input.targetKind === 'container') {
      if (input.strategy !== 'restart_relocation' || !input.stopSourceAfterSuccess) {
        targetCompatible = false;
        reasons.push('A container move must stop the source after verifying startup on the destination.');
      } else if (targetCompatible && Object.values(prerequisites).every(Boolean)) {
        try {
          const info = await this.containers.check(identity, peer, input.targetId);
          requiredCpu = info.cpuMillicores;
          requiredMem = info.memoryBytes;
          requiredStorage = storageForMove(info.imageBytes);
          estTransferBytes = info.imageBytes;
          prerequisites.containerPortable = true;
        } catch (err) {
          prerequisites.containerPortable = false;
          reasons.push(err instanceof Error ? err.message : 'The container cannot be moved.');
        }
      }
    } else if (input.targetKind === 'kvm_vm') {
      targetCompatible = false;
      const vmInfo = await this.hostAgent
        .get<{ name: string; state: string; vcpus: number; maxMemoryKiB: number }>(
          `/v1/compute/migrations/inspect-vm?name=${encodeURIComponent(input.targetId)}`,
        )
        .catch(() => null);
      const destKvm = Boolean(destNode?.inventory?.capabilities.kvmAvailable && destNode?.inventory?.capabilities.libvirtAvailable);
      prerequisites.sourceVmFound = Boolean(vmInfo);
      prerequisites.destinationKvmLibvirt = destKvm;
      if (!vmInfo) {
        reasons.push('Source KVM VM not found on libvirt');
      } else {
        requiredCpu = vmInfo.vcpus * 1000;
        requiredMem = vmInfo.maxMemoryKiB * 1024;
        estTransferBytes = Math.max(64 * 1024 * 1024, requiredMem);
      }
      if (!destKvm) {
        reasons.push('Destination host lacks KVM/libvirt hypervisor support');
      }
    }

    const fitsDest =
      Boolean(destNode?.capacity?.eligible) &&
      (destNode?.capacity?.eligibleCpuMillicores ?? 0) >= requiredCpu &&
      (destNode?.capacity?.eligibleMemoryBytes ?? 0) >= requiredMem &&
      (destNode?.capacity?.eligibleStorageBytes ?? 0) >= requiredStorage;
    prerequisites.destinationCapacitySufficient = fitsDest;
    if (!fitsDest) {
      targetCompatible = false;
      reasons.push(`Destination lacks required capacity (${requiredCpu}m CPU, ${Math.round(requiredMem / 1048576)} MiB RAM)`);
    }

    const net = this.networkMonitor.getPeerMetrics(peer);
    const compatible = Object.values(prerequisites).every(Boolean) && targetCompatible;

    const compatibilityReport: ComputeMigrationCompatibilityReport = {
      compatible,
      strategy: input.strategy,
      liveSupported,
      reasons,
      prerequisites,
      estimatedTransferBytes: estTransferBytes,
      estimatedDowntimeMs: compatible ? (net.rttMs ?? 20) + Math.round(estTransferBytes / Math.max(1024 * 1024, net.throughputBytesPerSec ?? 10 * 1024 * 1024) * 1000) : null,
      requiresSourceStopBeforeStart: input.strategy !== 'restart_relocation',
    };

    return {
      evaluatedAt: new Date().toISOString(),
      resourceSharingEnabled: cfg.resourceSharingEnabled,
      migrationEnabled: cfg.migrationEnabled,
      compatible,
      strategy: input.strategy,
      live: input.live,
      sourceInstallationId: identity.installationId,
      destinationInstallationId: peer.peerInstallationId,
      compatibilityReport,
      reason: compatible ? `Compatible (${input.strategy})` : reasons.join('; '),
    };
  }

  /**
   * Execute a safety-fenced workload or stateless service relocation with destination reservation,
   * health verification prior to switching, and rollback without destroying source on failure.
   */
  async executeMigration(orgId: string, userId: string, input: PlanComputeMigrationInput): Promise<ComputeMigrationView> {
    const preflight = await this.dryRunMigration(orgId, input);
    const cfg = await this.scheduler.ensureConfig(orgId);
    if (input.expectedConfigRevision != null && input.expectedConfigRevision !== cfg.configRevision) {
      throw conflict('SHARING_REVISION_STALE', 'Sharing config revision changed');
    }
    if (!cfg.resourceSharingEnabled || !cfg.migrationEnabled) {
      throw problem(403, 'MIGRATION_DISABLED', 'Master sharing switch and migration sub-control must both be enabled');
    }

    const peer = await this.prisma.connectPeer.findFirstOrThrow({
      where: { id: input.destinationPeerId, organizationId: orgId, trustStatus: 'trusted' },
    });

    if (!preflight.compatible) {
      const failedRec = await this.prisma.computeMigration.create({
        data: {
          organizationId: orgId,
          sourceInstallationId: preflight.sourceInstallationId,
          destinationInstallationId: peer.peerInstallationId,
          peerId: peer.id,
          targetKind: input.targetKind,
          targetId: input.targetId,
          strategy: input.strategy,
          live: input.live,
          state: 'preflight_failed',
          compatibilityReport: JSON.parse(JSON.stringify(preflight.compatibilityReport)),
          reason: preflight.reason,
          error: preflight.reason,
          configRevision: cfg.configRevision,
          initiatedByUserId: userId,
          completedAt: new Date(),
        },
      });
      throw badRequest('MIGRATION_INCOMPATIBLE', `${preflight.reason} (migration=${failedRec.id})`);
    }

    const migration = await this.prisma.$transaction(async tx => {
      if (input.targetKind === 'container') {
        // Serialize competing moves from the same immutable source without holding a lock across network I/O.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${orgId}), hashtext(${input.targetId}))`;
        const inProgress = await tx.computeMigration.findFirst({ where: {
          organizationId: orgId, targetKind: 'container', targetId: input.targetId,
          state: { in: ['reserving', 'transferring', 'verifying_destination', 'switching', 'cleanup_source', 'cancel_pending', 'rollback_pending'] },
        } });
        if (inProgress) throw conflict('MOVE_IN_PROGRESS', 'This container is already moving.');
      }
      return tx.computeMigration.create({ data: {
        organizationId: orgId,
        sourceInstallationId: preflight.sourceInstallationId,
        destinationInstallationId: peer.peerInstallationId,
        peerId: peer.id,
        targetKind: input.targetKind,
        targetId: input.targetId,
        strategy: input.strategy,
        live: input.live,
        state: 'reserving',
        compatibilityReport: JSON.parse(JSON.stringify(preflight.compatibilityReport)),
        reason: preflight.reason,
        configRevision: cfg.configRevision,
        initiatedByUserId: userId,
        startedAt: new Date(),
      } });
    });

    this.bus.emit('compute.migration_started', {
      orgId,
      actor: currentActor(),
      migrationId: migration.id,
      strategy: input.strategy,
      sourceInstallationId: preflight.sourceInstallationId,
      destinationInstallationId: peer.peerInstallationId,
      targetKind: input.targetKind,
      targetId: input.targetId,
    });

    const identity = await this.identityService.ensureIdentity(orgId);
    let destinationReplicaId: string | null = null;
    try {
      if (input.targetKind === 'container' && input.strategy === 'restart_relocation') {
        await this.containers.execute(identity, peer, migration);
      } else if (input.targetKind === 'workload' && input.strategy === 'restart_relocation') {
        const srcWl = await this.prisma.computeWorkload.findFirstOrThrow({
          where: { id: input.targetId, organizationId: orgId },
          include: { dependencies: { select: { dependsOnWorkloadId: true } } },
        });
        if (srcWl.state !== 'running' || srcWl.executionInstallationId !== identity.installationId || !srcWl.activeAttemptId) {
          throw conflict('SOURCE_NOT_RELOCATABLE', `Source workload in state "${srcWl.state}" cannot be relocated`);
        }
        const freshCfg = await this.scheduler.ensureConfig(orgId);
        if (!freshCfg.resourceSharingEnabled || !freshCfg.migrationEnabled || freshCfg.configRevision !== cfg.configRevision) {
          throw conflict('SHARING_DISABLED_DURING_MIGRATION', 'Sharing or migration disabled before destination reservation');
        }
        await this.prisma.computeMigration.update({ where: { id: migration.id, state: 'reserving' }, data: { state: 'transferring' } });

        // Submit fenced replacement workload pinned strictly to destination peer (zero retries / zero work stealing)
        const migratedWl = await this.orchestrator.submitWorkload(
          orgId,
          userId,
          {
            idempotencyKey: `mig-${migration.id}`,
            name: `${srcWl.name} (relocated)`,
            category: srcWl.category as never,
            runtime: srcWl.runtime as never,
            image: srcWl.image,
            imageDigest: srcWl.imageDigest,
            command: srcWl.command,
            arguments: (Array.isArray(srcWl.arguments) ? srcWl.arguments : []) as string[],
            env: srcWl.envVarsEncrypted ? JSON.parse(this.secrets.open(srcWl.envVarsEncrypted)) : undefined,
            secretNames: srcWl.secretNames,
            inputArtifacts: (Array.isArray(srcWl.inputArtifacts) ? srcWl.inputArtifacts : []) as never,
            outputDeclarations: (Array.isArray(srcWl.outputDeclarations) ? srcWl.outputDeclarations : []) as never,
            cpuMillicores: srcWl.cpuMillicores,
            memoryBytes: Number(srcWl.memoryBytes),
            storageBytes: Number(srcWl.storageBytes),
            diskReadBps: srcWl.diskReadBps == null ? null : Number(srcWl.diskReadBps),
            diskWriteBps: srcWl.diskWriteBps == null ? null : Number(srcWl.diskWriteBps),
            requiredArch: srcWl.requiredArch,
            pidsLimit: srcWl.pidsLimit,
            gpuCount: 0,
            gpuMemoryBytes: 0,
            maxDurationSec: srcWl.maxDurationSec,
            priority: srcWl.priority,
            capabilities: srcWl.capabilities as never,
            distributionStrategy: 'offload_single',
            networkAccess: srcWl.networkAccess as never,
            allowedDestinations: [peer.peerInstallationId],
            targetInstallationId: peer.peerInstallationId,
            dependencyIds: srcWl.dependencies.map((d) => d.dependsOnWorkloadId),
            maxRetries: 0,
            workStealEligible: false,
            sideEffects: srcWl.sideEffects as never,
            idempotent: srcWl.idempotent,
            duplicateExecutionTolerant: srcWl.duplicateExecutionTolerant,
            stateOwnership: srcWl.stateOwnership as never,
            checkpointSupport: srcWl.checkpointSupport as never,
            preemptionBehavior: srcWl.preemptionBehavior as never,
            dataLocality: srcWl.dataLocality as never,
          },
          { deferDispatch: true, migrationId: migration.id },
        );
        await this.orchestrator.rebalance(orgId, {
          trigger: 'manual',
          targetWorkloadId: migratedWl.id,
          targetHint: peer.peerInstallationId,
          refreshPeers: true,
          maxDispatch: 1,
        });

        // Positively verify destination reservation, transfer, runtime startup, and actual execution on target peer
        const verifyDeadline = Date.now() + Math.min(30_000, Math.max(10_000, srcWl.maxDurationSec * 1000));
        let verifiedAttempt: { id: string; reservationId: string | null } | null = null;
        let actualTransferredBytes = 0;
        let lastObservedReason = 'Destination workload did not verify runtime startup before deadline';

        while (Date.now() < verifyDeadline) {
          const curMig = await this.prisma.computeMigration.findUnique({ where: { id: migration.id }, select: { state: true } });
          if (curMig?.state !== 'verifying_destination') {
            throw conflict('MIGRATION_CANCELLED', 'Migration cancelled during destination verification');
          }

          const destWl = await this.prisma.computeWorkload.findUnique({
            where: { id: migratedWl.id },
            include: {
              attempts: { orderBy: { attemptNumber: 'desc' } },
              artifacts: true,
            },
          });
          if (!destWl) {
            throw conflict('DESTINATION_WORKLOAD_MISSING', 'Replacement workload record disappeared before verification');
          }

          const destAttempt = destWl.attempts.find((a) => a.id === destWl.activeAttemptId && a.executionInstallationId === peer.peerInstallationId);

          if (['failed', 'cancelled', 'outcome_unknown', 'preempted'].includes(destWl.state)) {
            lastObservedReason = destWl.failureReason ?? destAttempt?.failureReason ?? `Destination execution ended in "${destWl.state}"`;
            throw problem(502, 'DESTINATION_VERIFICATION_FAILED', `${lastObservedReason}; source preserved`);
          }
          if (destAttempt && ['failed', 'rejected', 'preempted', 'cancelled'].includes(destAttempt.state)) {
            lastObservedReason = destAttempt.failureReason ?? `Destination attempt entered "${destAttempt.state}"`;
            throw problem(502, 'DESTINATION_VERIFICATION_FAILED', `${lastObservedReason}; source preserved`);
          }
          if (
            destAttempt && !destAttempt.fenced &&
            destAttempt.reservationId &&
            ['running', 'collecting_results', 'completed'].includes(destWl.state) &&
            ['running', 'completed'].includes(destAttempt.state)
          ) {
            const { data: proof } = await this.peerClient.callTrustedPeer<{
              workloadId: string;
              originAttemptId: string;
              allocationId: string;
              reservationId: string;
              executionInstallationId: string;
              state: string;
              runtimeVerified: boolean;
              cleanupStatus: string;
              exitCode: number | null;
            }>({
              identity, peer, method: 'POST',
              path: `/api/v1/connect/peer/compute/workloads/${destWl.id}/status`,
              body: { verifyRuntime: true },
              timeoutMs: 6_000,
            });
            if (proof.workloadId !== destWl.id || !proof.allocationId || proof.originAttemptId !== destAttempt.id ||
                proof.reservationId !== destAttempt.reservationId || proof.executionInstallationId !== peer.peerInstallationId) {
              throw conflict('DESTINATION_IDENTITY_MISMATCH', 'Destination did not confirm the active replacement attempt');
            }
            const running = proof.state === 'running' && proof.runtimeVerified === true;
            const completed = proof.state === 'completed' && proof.exitCode === 0 && proof.cleanupStatus === 'verified' &&
              destWl.state === 'completed' && destAttempt.state === 'completed';
            if (!running && !completed) {
              await new Promise((r) => setTimeout(r, 150));
              continue;
            }
            verifiedAttempt = { id: destAttempt.id, reservationId: destAttempt.reservationId };
            const artifactBytes = destWl.artifacts.reduce((sum, art) => sum + Number(art.bytesTransferred), 0);
            actualTransferredBytes = Math.max(Number(destWl.bytesTransferred ?? 0n), artifactBytes);
            break;
          }
          await new Promise((r) => setTimeout(r, 150));
        }

        if (!verifiedAttempt) {
          throw problem(504, 'DESTINATION_VERIFICATION_TIMEOUT', `${lastObservedReason}; source preserved`);
        }

        await this.switchWorkload({
          orgId, migrationId: migration.id, revision: cfg.configRevision,
          sourceId: srcWl.id, sourceAttemptId: srcWl.activeAttemptId, destinationId: migratedWl.id,
          destinationAttemptId: verifiedAttempt.id, installationId: peer.peerInstallationId,
          reservationId: verifiedAttempt.reservationId!, bytes: actualTransferredBytes,
          stopSource: input.stopSourceAfterSuccess,
        });

        await this.prisma.computeMigration.update({ where: { id: migration.id, state: 'switching' }, data: { state: 'cleanup_source' } });
        if (input.stopSourceAfterSuccess) {
          let sourceCleanupVerified = false;
          let sourceCleanupErr: string | null = null;
          try {
            const stopDeadline = Date.now() + 12_000;
            let lastStopState = 'unknown';
            while (Date.now() < stopDeadline) {
              const wlAfter = await this.prisma.computeWorkload.findUnique({
                where: { id: srcWl.id },
                select: { state: true, attempts: { where: { id: srcWl.activeAttemptId }, select: { allocationId: true } } },
              });
              const allocIds = (wlAfter?.attempts ?? [])
                .map((a) => a.allocationId)
                .filter((id): id is string => Boolean(id));
              const allocs = allocIds.length
                ? await this.prisma.computeAllocation.findMany({
                    where: { id: { in: allocIds } },
                    select: { state: true, cleanupStatus: true },
                  })
                : [];
              lastStopState = `wl=${wlAfter?.state ?? 'missing'}, allocs=${JSON.stringify(allocs)}`;
              const noRunningAllocs = allocs.length === 1 && allocs[0]?.state === 'terminated' && allocs[0].cleanupStatus === 'verified';
              if (wlAfter && ['cancelled', 'completed'].includes(wlAfter.state) && noRunningAllocs) {
                sourceCleanupVerified = true;
                break;
              }
              await new Promise((r) => setTimeout(r, 150));
            }
            if (!sourceCleanupVerified) {
              sourceCleanupErr = `Destination verified active, but source workload termination/cleanup did not verify within 12s (${lastStopState})`;
            }
          } catch (cleanupErr) {
            sourceCleanupErr = `Destination verified active, but source cancellation failed: ${cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)}`;
          }
          if (!sourceCleanupVerified) {
            const unresolved = await this.prisma.computeMigration.update({
              where: { id: migration.id },
              data: { state: 'failed', error: sourceCleanupErr, completedAt: new Date() },
            });
            this.bus.emit('compute.migration_completed', {
              orgId,
              actor: currentActor(),
              migrationId: unresolved.id,
              strategy: unresolved.strategy,
              state: 'failed',
              durationMs: null,
            });
            return this.getMigration(orgId, unresolved.id);
          }
        }
      } else if (input.targetKind === 'service' && input.strategy === 'restart_relocation') {
        const svc = await this.prisma.computeRegisteredService.findFirstOrThrow({
          where: { id: input.targetId, organizationId: orgId },
          include: { replicas: true },
        });
        await this.prisma.computeMigration.update({ where: { id: migration.id, state: 'reserving' }, data: { state: 'transferring' } });
        const source = svc.replicas.find(r => r.isLocal && r.state === 'healthy');
        if (!source?.allocationId) throw conflict('SOURCE_CHANGED', 'Local replica is unavailable');
        const scaled = await this.serviceReplication.evaluateAndScale(orgId, svc.id, {
          desiredRemoteReplicas: svc.replicas.filter((r) => !r.isLocal && r.state === 'healthy').length + 1,
          drainAction: 'drain',
        }, peer.id, id => { destinationReplicaId = id; }, migration.id);
        const newRemote = scaled.replicas?.find(r => r.id === destinationReplicaId && !r.isLocal &&
          r.installationId === peer.peerInstallationId && r.state === 'healthy');
        if (!newRemote?.reservationId || !newRemote.allocationId) {
          throw problem(502, 'DESTINATION_HEALTH_FAILED', 'Destination service replica failed health verification; source preserved');
        }
        await this.switchService({
          orgId, migrationId: migration.id, serviceId: svc.id, sourceId: source.id, sourceAllocationId: source.allocationId,
          destinationId: newRemote.id, destinationAllocationId: newRemote.allocationId, reservationId: newRemote.reservationId,
          installationId: peer.peerInstallationId, revision: cfg.configRevision, stopSource: input.stopSourceAfterSuccess,
        });
        await this.prisma.computeMigration.update({ where: { id: migration.id, state: 'switching' }, data: { state: 'cleanup_source' } });
        if (input.stopSourceAfterSuccess) {
          try {
            await this.serviceReplication.drainAndStopReplica(orgId, source.id, 'drain');
          } catch (drainErr) {
            const unresolved = await this.prisma.computeMigration.update({
              where: { id: migration.id },
              data: {
                state: 'failed',
                error: `Destination service replica is healthy, but local source replica drain failed: ${drainErr instanceof Error ? drainErr.message : String(drainErr)}`,
                completedAt: new Date(),
              },
            });
            return this.getMigration(orgId, unresolved.id);
          }
        }
      } else {
        throw badRequest('UNSUPPORTED_MIGRATION_EXECUTION', `Strategy "${input.strategy}" for targetKind="${input.targetKind}" is disabled in this release`);
      }

      const done = await this.prisma.computeMigration.update({
        where: { id: migration.id, state: 'cleanup_source' },
        data: { state: 'completed', completedAt: new Date() },
      });
      this.bus.emit('compute.migration_completed', {
        orgId,
        actor: currentActor(),
        migrationId: done.id,
        strategy: done.strategy,
        state: 'completed',
        durationMs: done.completedAt && done.startedAt ? done.completedAt.getTime() - done.startedAt.getTime() : null,
      });
      return this.getMigration(orgId, done.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const current = await this.prisma.computeMigration.findUniqueOrThrow({ where: { id: migration.id } });
      const nextState = await this.failMigration(current, msg);
      if (nextState !== 'failed') return this.getMigration(orgId, migration.id);
      this.bus.emit('compute.migration_completed', {
        orgId,
        actor: currentActor(),
        migrationId: migration.id,
        strategy: migration.strategy,
        state: nextState,
        durationMs: null,
      });
      return this.getMigration(orgId, migration.id);
    }
  }

  private async switchService(input: {
    orgId: string; migrationId: string; serviceId: string; revision: number; sourceId: string; sourceAllocationId: string;
    destinationId: string; destinationAllocationId: string; installationId: string; reservationId: string; stopSource: boolean;
  }) {
    const { orgId, serviceId } = input;
    await this.prisma.$transaction(async tx => {
      // Match the slot claim order. Keep the old route until both leases and policy are verified.
      await tx.$executeRaw`SELECT id FROM compute_registered_service WHERE id = ${serviceId} AND "organizationId" = ${orgId} FOR UPDATE`;
      await tx.$executeRaw`SELECT id FROM compute_scheduler_config WHERE "organizationId" = ${orgId} FOR SHARE`;
      const config = await tx.computeSchedulerConfig.findUnique({
        where: { organizationId: orgId, resourceSharingEnabled: true, migrationEnabled: true, serviceReplicationEnabled: true,
          serviceLoadBalancingEnabled: true, configRevision: input.revision },
      });
      if (!config) throw conflict('MIGRATION_POLICY_CHANGED', 'Service migration policy changed');
      await tx.$executeRaw`SELECT id FROM compute_service_replica WHERE "serviceId" = ${serviceId}
        AND "organizationId" = ${orgId} ORDER BY id FOR UPDATE`;
      const service = await tx.computeRegisteredService.findFirst({
        where: { id: serviceId, organizationId: orgId }, include: { replicas: true },
      });
      if (!service?.enabled || (service.allowedDestinations.length && !service.allowedDestinations.includes(input.installationId))) {
        throw conflict('SERVICE_CHANGED', 'Service no longer allows the selected destination');
      }
      const now = new Date();
      const healthy = service.replicas.filter(r => r.state === 'healthy' && r.healthStatus === 'healthy' &&
        r.weight > 0 && r.leaseExpiresAt && r.leaseExpiresAt > now);
      if (!healthy.some(r => r.isLocal && r.id === input.sourceId && r.allocationId === input.sourceAllocationId) ||
          !healthy.some(r => !r.isLocal && r.id === input.destinationId && r.installationId === input.installationId &&
            r.allocationId === input.destinationAllocationId && r.reservationId === input.reservationId) ||
          healthy.length - Number(input.stopSource) < service.minReplicas) {
        throw conflict('SERVICE_CHANGED', 'Service replica health or ownership changed');
      }
      await tx.computeMigration.update({
        where: { id: input.migrationId, organizationId: orgId, state: 'transferring' },
        data: { state: 'switching', reservationId: input.reservationId, stateBytesTransferred: 0n },
      });
      if (input.stopSource) await tx.computeServiceReplica.update({
        where: { id: input.sourceId, organizationId: orgId, allocationId: input.sourceAllocationId, state: 'healthy' },
        data: { state: 'draining', weight: 0 },
      });
    });
  }

  private async switchWorkload(input: {
    orgId: string; migrationId: string; revision: number; sourceId: string; sourceAttemptId: string;
    destinationId: string; destinationAttemptId: string; installationId: string; reservationId: string;
    bytes: number; stopSource: boolean;
  }) {
    const { orgId, sourceId, destinationId, sourceAttemptId, destinationAttemptId } = input;
    // No peer I/O under these locks. A cancellation or supersession after the
    // runtime probe must invalidate the switch before source cleanup is requested.
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_scheduler_config WHERE "organizationId" = ${orgId} FOR SHARE`;
      const current = await tx.computeSchedulerConfig.findUnique({
        where: { organizationId: orgId, resourceSharingEnabled: true, migrationEnabled: true, configRevision: input.revision },
      });
      if (!current) throw conflict('MIGRATION_POLICY_CHANGED', 'Migration policy changed during destination verification');
      await tx.$executeRaw`SELECT id FROM compute_workload WHERE "organizationId" = ${orgId}
        AND id IN (${sourceId}, ${destinationId}) ORDER BY id FOR UPDATE`;
      await tx.$executeRaw`SELECT id FROM compute_execution_attempt WHERE "organizationId" = ${orgId}
        AND id IN (${sourceAttemptId}, ${destinationAttemptId}) ORDER BY id FOR UPDATE`;
      const source = await tx.computeWorkload.findFirst({
        where: { organizationId: orgId, id: sourceId, state: 'running', activeAttemptId: sourceAttemptId,
          attempts: { some: { id: sourceAttemptId, state: 'running', fenced: false } } },
        select: { id: true },
      });
      if (!source) throw conflict('SOURCE_CHANGED', 'Source execution changed during migration');
      const target = await tx.computeWorkload.findFirst({
        where: { organizationId: orgId, id: destinationId, activeAttemptId: destinationAttemptId,
          executionInstallationId: input.installationId, state: { in: ['running', 'collecting_results', 'completed'] },
          attempts: { some: { id: destinationAttemptId, executionInstallationId: input.installationId,
            reservationId: input.reservationId, fenced: false,
            OR: [{ state: 'running' }, { state: 'completed', exitCode: 0, cleanupStatus: 'verified' }] } } },
        select: { id: true },
      });
      if (!target) throw conflict('DESTINATION_CHANGED', 'Replacement execution changed during migration');
      await tx.computeMigration.update({
        where: { id: input.migrationId, organizationId: orgId, state: 'verifying_destination', newWorkloadId: destinationId },
        data: { state: 'switching', reservationId: input.reservationId, stateBytesTransferred: BigInt(input.bytes) },
      });
      if (input.stopSource) await tx.computeWorkload.update({
        where: { id: sourceId, organizationId: orgId, activeAttemptId: sourceAttemptId, state: 'running' },
        data: { state: 'cancel_requested' },
      });
    });
  }

  async cancelMigration(orgId: string, migrationId: string): Promise<ComputeMigrationView> {
    const row = await this.prisma.computeMigration.findFirst({ where: { id: migrationId, organizationId: orgId } });
    if (!row) throw notFound('Compute migration');
    const cancelled = await this.prisma.computeMigration.updateMany({
      where: { id: row.id, organizationId: orgId,
        state: { in: ['planned', 'preflight_passed', 'reserving', 'transferring', 'verifying_destination'] } },
      data: { state: 'cancel_pending', error: 'Cancelled by administrator prior to switch', completedAt: null },
    });
    if (cancelled.count) {
      // The replacement may have committed between the first read and the fence.
      const current = await this.prisma.computeMigration.findUniqueOrThrow({ where: { id: migrationId, organizationId: orgId } });
      await this.finishCleanup(current, 'cancel_pending');
    }
    return this.getMigration(orgId, row.id);
  }

  async handlePeerMigrationReceive(ctx: AuthenticatedPeerContext, body: { migrationId: string; strategy: string; container?: ContainerTransfer }) {
    if (body.strategy === 'restart_relocation' && body.container) {
      return this.receiver.receive(ctx, body.migrationId, body.container);
    }
    if (!ctx.peer.inboundPermissions.includes('compute:workloads:execute')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:workloads:execute permission');
    }
    const cfg = await this.scheduler.ensureConfig(ctx.identity.organizationId);
    if (!cfg.resourceSharingEnabled || !cfg.migrationEnabled) {
      throw problem(403, 'MIGRATION_DISABLED', 'Destination resource sharing or migration is disabled');
    }
    // Restart relocation is admitted through the workload or service endpoint.
    // This frame contains no runtime state or reservation to verify.
    return { accepted: false, migrationId: body.migrationId, strategy: body.strategy, reason: 'MIGRATION_STATE_TRANSFER_UNSUPPORTED' };
  }

  async listMigrations(orgId: string, limit = 30): Promise<ComputeMigrationView[]> {
    const [rows, nodes] = await Promise.all([
      this.prisma.computeMigration.findMany({
        where: { organizationId: orgId },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      this.prisma.computeNodeInventory.findMany({
        where: { organizationId: orgId },
        select: { installationId: true, serverName: true },
      }),
    ]);
    const names = new Map(nodes.map((n) => [n.installationId, n.serverName]));
    return rows.map((r) => this.mapMigration(r, names));
  }

  async getMigration(orgId: string, migrationId: string): Promise<ComputeMigrationView> {
    const [row, nodes] = await Promise.all([
      this.prisma.computeMigration.findFirst({ where: { id: migrationId, organizationId: orgId } }),
      this.prisma.computeNodeInventory.findMany({
        where: { organizationId: orgId },
        select: { installationId: true, serverName: true },
      }),
    ]);
    if (!row) throw notFound('Compute migration');
    return this.mapMigration(row, new Map(nodes.map((n) => [n.installationId, n.serverName])));
  }

  private mapMigration(
    r: {
      id: string;
      sourceInstallationId: string;
      destinationInstallationId: string;
      targetKind: string;
      targetId: string;
      strategy: string;
      live: boolean;
      state: string;
      reservationId: string | null;
      newWorkloadId: string | null;
      checkpointDigest: string | null;
      stateBytesTransferred: bigint;
      compatibilityReport: unknown;
      reason: string;
      error: string | null;
      initiatedByUserId: string | null;
      startedAt: Date | null;
      completedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
    },
    names: Map<string, string>,
  ): ComputeMigrationView {
    return {
      id: r.id,
      sourceInstallationId: r.sourceInstallationId,
      sourceServerName: names.get(r.sourceInstallationId) ?? null,
      destinationInstallationId: r.destinationInstallationId,
      destinationServerName: names.get(r.destinationInstallationId) ?? null,
      targetKind: r.targetKind as ComputeMigrationTargetKind,
      targetId: r.targetId,
      strategy: r.strategy as ComputeMigrationStrategy,
      live: r.live,
      state: r.state as ComputeMigrationState,
      reservationId: r.reservationId,
      newWorkloadId: r.newWorkloadId,
      checkpointDigest: r.checkpointDigest,
      stateBytesTransferred: Number(r.stateBytesTransferred),
      compatibilityReport: (r.compatibilityReport ?? {}) as ComputeMigrationCompatibilityReport,
      reason: r.reason,
      error: r.error,
      initiatedByUserId: r.initiatedByUserId,
      startedAt: r.startedAt ? r.startedAt.toISOString() : null,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}
