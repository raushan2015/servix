import { randomUUID } from 'node:crypto';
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
import type { PlanComputeMigrationInput } from '@servix/validation';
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
  ) {
    this.secrets = new SecretBox(env);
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
      peerOnline: Boolean(destNode && destNode.connectionState === 'online' && !destNode.stale),
      destinationContributing: Boolean(destNode?.contributionEnabled && destNode.capacity?.eligible),
      destinationProtectedOk: Boolean(destNode && ['normal', 'recovering'].includes(destNode.protectionState)),
    };

    if (!cfg.resourceSharingEnabled) reasons.push('Master resource sharing switch is OFF');
    if (!cfg.migrationEnabled) reasons.push('Workload migration sub-control is OFF');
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
        `Target kind "${input.targetKind}" cannot be automatically migrated in this release (only registered Servix workloads and stateless services support restart_relocation)`,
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
      prerequisites.sourceStateRelocatable = !['cancelled', 'failed', 'cancel_requested'].includes(wl.state);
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
        const restartOk = wl.capabilities.includes('restartable') && (wl.sideEffects === 'none' || wl.sideEffects === 'idempotent');
        prerequisites.restartableWorkload = restartOk;
        if (!restartOk) {
          targetCompatible = false;
          reasons.push('Workload does not declare restartable capability and safe sideEffects');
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
      const svc = await this.prisma.computeRegisteredService.findFirst({ where: { id: input.targetId, organizationId: orgId } });
      if (!svc) throw notFound('Registered compute service');
      requiredCpu = svc.cpuMillicores;
      requiredMem = Number(svc.memoryBytes);
      estTransferBytes = 0;
      const stateless = svc.stateOwnership === 'shared_stateless';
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
      targetCompatible = false;
      const cInfo = await this.hostAgent
        .get<{ name: string; running: boolean; memoryBytes: number; cpuMillicores: number }>(
          `/v1/compute/migrations/inspect-container?id=${encodeURIComponent(input.targetId)}`,
        )
        .catch(() => null);
      if (!cInfo) {
        reasons.push('Source container unavailable or protected from migration');
      } else {
        requiredCpu = cInfo.cpuMillicores;
        requiredMem = cInfo.memoryBytes;
        if (input.strategy === 'checkpoint_relocation') {
          const criuBoth = Boolean(localNode?.inventory?.capabilities.criuAvailable && destNode?.inventory?.capabilities.criuAvailable);
          prerequisites.criuAvailable = criuBoth;
          if (!criuBoth) {
            reasons.push('CRIU checkpoint-restore unavailable on source or destination');
          }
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

    const migration = await this.prisma.computeMigration.create({
      data: {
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
      },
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
    let destReservationId: string | null = null;
    let createdDestWorkloadId: string | null = null;
    let switchedOwnership = false;
    try {
      if (input.targetKind === 'workload' && input.strategy === 'restart_relocation') {
        const srcWl = await this.prisma.computeWorkload.findFirstOrThrow({ where: { id: input.targetId, organizationId: orgId } });
        if (['cancelled', 'failed', 'cancel_requested'].includes(srcWl.state)) {
          throw conflict('SOURCE_NOT_RELOCATABLE', `Source workload in state "${srcWl.state}" cannot be relocated`);
        }
        const freshCfg = await this.scheduler.ensureConfig(orgId);
        if (!freshCfg.resourceSharingEnabled || !freshCfg.migrationEnabled || freshCfg.configRevision !== cfg.configRevision) {
          throw conflict('SHARING_DISABLED_DURING_MIGRATION', 'Sharing or migration disabled before destination reservation');
        }
        await this.prisma.computeMigration.update({ where: { id: migration.id }, data: { state: 'transferring' } });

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
            secretNames: srcWl.secretNames,
            inputArtifacts: (Array.isArray(srcWl.inputArtifacts) ? srcWl.inputArtifacts : []) as never,
            outputDeclarations: (Array.isArray(srcWl.outputDeclarations) ? srcWl.outputDeclarations : []) as never,
            cpuMillicores: srcWl.cpuMillicores,
            memoryBytes: Number(srcWl.memoryBytes),
            storageBytes: Number(srcWl.storageBytes),
            pidsLimit: srcWl.pidsLimit,
            gpuCount: 0,
            gpuMemoryBytes: 0,
            maxDurationSec: srcWl.maxDurationSec,
            priority: srcWl.priority,
            capabilities: ['remotely_executable', 'restartable', 'stateless'],
            distributionStrategy: 'offload_single',
            networkAccess: srcWl.networkAccess as never,
            allowedDestinations: [peer.peerInstallationId],
            targetInstallationId: peer.peerInstallationId,
            dependencyIds: [],
            maxRetries: 0,
            workStealEligible: false,
            sideEffects: srcWl.sideEffects as never,
            idempotent: srcWl.idempotent,
            duplicateExecutionTolerant: false,
            stateOwnership: srcWl.stateOwnership as never,
            checkpointSupport: srcWl.checkpointSupport as never,
            preemptionBehavior: srcWl.preemptionBehavior as never,
            dataLocality: 'any',
          },
          { deferDispatch: true },
        );
        createdDestWorkloadId = migratedWl.id;

        await this.prisma.computeMigration.update({
          where: { id: migration.id },
          data: {
            state: 'verifying_destination',
            newWorkloadId: migratedWl.id,
          },
        });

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
          if (curMig?.state === 'cancelled') {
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

          const destAttempt = destWl.attempts.find((a) => a.executionInstallationId === peer.peerInstallationId);
          if (destAttempt?.reservationId) {
            destReservationId = destAttempt.reservationId;
          }

          if (['failed', 'cancelled', 'outcome_unknown', 'preempted'].includes(destWl.state)) {
            lastObservedReason = destWl.failureReason ?? destAttempt?.failureReason ?? `Destination execution ended in "${destWl.state}"`;
            throw problem(502, 'DESTINATION_VERIFICATION_FAILED', `${lastObservedReason}; source preserved`);
          }
          if (destAttempt && ['failed', 'rejected', 'preempted', 'cancelled'].includes(destAttempt.state)) {
            lastObservedReason = destAttempt.failureReason ?? `Destination attempt entered "${destAttempt.state}"`;
            throw problem(502, 'DESTINATION_VERIFICATION_FAILED', `${lastObservedReason}; source preserved`);
          }
          if (
            destAttempt &&
            destAttempt.reservationId &&
            ['running', 'collecting_results', 'completed'].includes(destWl.state) &&
            ['running', 'completed'].includes(destAttempt.state)
          ) {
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

        // Ownership handoff only after destination execution is positively verified
        switchedOwnership = true;
        await this.prisma.computeMigration.update({
          where: { id: migration.id },
          data: {
            state: 'switching',
            reservationId: verifiedAttempt.reservationId,
            stateBytesTransferred: BigInt(actualTransferredBytes),
          },
        });

        await this.prisma.computeMigration.update({ where: { id: migration.id }, data: { state: 'cleanup_source' } });
        if (input.stopSourceAfterSuccess) {
          const srcFresh = await this.prisma.computeWorkload.findFirst({ where: { id: srcWl.id, organizationId: orgId } });
          if (srcFresh && !['completed', 'failed', 'cancelled'].includes(srcFresh.state)) {
            let sourceCleanupVerified = false;
            let sourceCleanupErr: string | null = null;
            try {
              await this.orchestrator.cancelWorkload(orgId, srcWl.id);
              const stopDeadline = Date.now() + 12_000;
              let lastStopState = 'unknown';
              while (Date.now() < stopDeadline) {
                const wlAfter = await this.prisma.computeWorkload.findUnique({
                  where: { id: srcWl.id },
                  select: { state: true, attempts: { select: { allocationId: true, state: true, cleanupStatus: true } } },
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
                const noRunningAllocs = allocs.every(
                  (al) => !['preparing', 'running', 'reconciling'].includes(al.state) && !['pending', 'reconciling', 'failed'].includes(al.cleanupStatus),
                );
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
        }
      } else if (input.targetKind === 'service' && input.strategy === 'restart_relocation') {
        const svc = await this.prisma.computeRegisteredService.findFirstOrThrow({
          where: { id: input.targetId, organizationId: orgId },
          include: { replicas: true },
        });
        await this.prisma.computeMigration.update({ where: { id: migration.id }, data: { state: 'transferring' } });
        const scaled = await this.serviceReplication.evaluateAndScale(orgId, svc.id, {
          desiredRemoteReplicas: Math.max(1, svc.replicas.filter((r) => !r.isLocal && r.state === 'healthy').length + 1),
          drainAction: 'drain',
        });
        const newRemote = scaled.replicas?.find((r) => !r.isLocal && r.installationId === peer.peerInstallationId && r.state === 'healthy');
        if (!newRemote) {
          throw problem(502, 'DESTINATION_HEALTH_FAILED', 'Destination service replica failed health verification; source preserved');
        }
        switchedOwnership = true;
        await this.prisma.computeMigration.update({
          where: { id: migration.id },
          data: { state: 'switching', reservationId: newRemote.reservationId ?? null, stateBytesTransferred: 0n },
        });
        destReservationId = newRemote.reservationId ?? null;
        await this.prisma.computeMigration.update({ where: { id: migration.id }, data: { state: 'cleanup_source' } });
        if (input.stopSourceAfterSuccess) {
          try {
            for (const localRep of svc.replicas.filter((r) => r.isLocal && ['starting', 'healthy', 'degraded'].includes(r.state))) {
              await this.serviceReplication.drainAndStopReplica(orgId, localRep.id, 'drain');
            }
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
        where: { id: migration.id },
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
      if (!switchedOwnership) {
        if (createdDestWorkloadId) {
          await this.orchestrator.cancelWorkload(orgId, createdDestWorkloadId).catch(() => undefined);
        }
        if (destReservationId) {
          await this.peerClient
            .callTrustedPeer({
              identity,
              peer,
              method: 'POST',
              path: `/api/v1/connect/peer/compute/reservations/${destReservationId}/release`,
              body: {},
              timeoutMs: 6_000,
            })
            .catch(() => undefined);
        }
      }
      const nextState: ComputeMigrationState = switchedOwnership ? 'failed' : 'rolled_back';
      await this.prisma.computeMigration.update({
        where: { id: migration.id },
        data: { state: nextState, error: msg, completedAt: new Date() },
      });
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

  async cancelMigration(orgId: string, migrationId: string): Promise<ComputeMigrationView> {
    const row = await this.prisma.computeMigration.findFirst({ where: { id: migrationId, organizationId: orgId } });
    if (!row) throw notFound('Compute migration');
    if (['switching', 'cleanup_source', 'completed', 'rolled_back', 'failed', 'cancelled', 'preflight_failed'].includes(row.state)) {
      return this.getMigration(orgId, row.id);
    }
    if (row.newWorkloadId) {
      await this.orchestrator.cancelWorkload(orgId, row.newWorkloadId).catch(() => undefined);
    }
    await this.prisma.computeMigration.update({
      where: { id: row.id },
      data: { state: 'cancelled', error: 'Cancelled by administrator prior to switch', completedAt: new Date() },
    });
    return this.getMigration(orgId, row.id);
  }

  async handlePeerMigrationReceive(ctx: AuthenticatedPeerContext, body: { migrationId: string; strategy: string }) {
    if (!ctx.peer.inboundPermissions.includes('compute:workloads:execute')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:workloads:execute permission');
    }
    const cfg = await this.scheduler.ensureConfig(ctx.identity.organizationId);
    if (!cfg.resourceSharingEnabled || !cfg.migrationEnabled) {
      throw problem(403, 'MIGRATION_DISABLED', 'Destination resource sharing or migration is disabled');
    }
    return { accepted: true, migrationId: body.migrationId, strategy: body.strategy };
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
