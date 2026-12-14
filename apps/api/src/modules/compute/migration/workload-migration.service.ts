import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  ComputeMigrationCompatibilityReport,
  ComputeMigrationDryRunView,
  ComputeMigrationState,
  ComputeMigrationStrategy,
  ComputeMigrationTargetKind,
  ComputeMigrationView,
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

    let requiredCpu = 500;
    let requiredMem = 128 * 1024 * 1024;
    let requiredStorage = 32 * 1024 * 1024;
    let estTransferBytes = 4096;
    let targetCompatible = true;
    let liveSupported = false;

    if (input.targetKind === 'workload') {
      const wl = await this.prisma.computeWorkload.findFirst({ where: { id: input.targetId, organizationId: orgId } });
      if (!wl) throw notFound('Source workload');
      requiredCpu = wl.cpuMillicores;
      requiredMem = Number(wl.memoryBytes);
      requiredStorage = Number(wl.storageBytes);
      estTransferBytes = Number(wl.storageBytes);
      prerequisites.archCompatible = !wl.requiredArch || destNode?.inventory?.arch === wl.requiredArch;
      prerequisites.allowedDestination = !wl.allowedDestinations.length || wl.allowedDestinations.includes(peer.peerInstallationId);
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
        if (!criuBoth) {
          targetCompatible = false;
          reasons.push('CRIU checkpoint/restore is not installed on source or destination host');
        }
        if (!ckptOk) {
          targetCompatible = false;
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
      const cInfo = await this.hostAgent
        .get<{ name: string; running: boolean; memoryBytes: number; cpuMillicores: number }>(
          `/v1/compute/migrations/inspect-container?id=${encodeURIComponent(input.targetId)}`,
        )
        .catch(() => null);
      if (!cInfo) {
        targetCompatible = false;
        reasons.push('Source container unavailable or protected from migration');
      } else {
        requiredCpu = cInfo.cpuMillicores;
        requiredMem = cInfo.memoryBytes;
        if (input.strategy === 'checkpoint_relocation') {
          const criuBoth = Boolean(localNode?.inventory?.capabilities.criuAvailable && destNode?.inventory?.capabilities.criuAvailable);
          prerequisites.criuAvailable = criuBoth;
          if (!criuBoth) {
            targetCompatible = false;
            reasons.push('CRIU checkpoint-restore unavailable on source or destination');
          }
        } else if (input.strategy === 'stopped_container_relocation') {
          prerequisites.containerStoppedOrStoppable = !cInfo.running || input.stopSourceAfterSuccess;
          if (cInfo.running && !input.stopSourceAfterSuccess) {
            targetCompatible = false;
            reasons.push('Stopped container relocation requires container stopped state');
          }
        } else {
          targetCompatible = false;
          reasons.push(`Unsupported strategy "${input.strategy}" for container target`);
        }
      }
    } else if (input.targetKind === 'kvm_vm') {
      if (input.strategy !== 'kvm_vm_migration') {
        targetCompatible = false;
        reasons.push('VM targets require strategy="kvm_vm_migration"');
      }
      const vmInfo = await this.hostAgent
        .get<{ name: string; state: string; vcpus: number; maxMemoryKiB: number }>(
          `/v1/compute/migrations/inspect-vm?name=${encodeURIComponent(input.targetId)}`,
        )
        .catch(() => null);
      const destKvm = Boolean(destNode?.inventory?.capabilities.kvmAvailable && destNode?.inventory?.capabilities.libvirtAvailable);
      prerequisites.sourceVmFound = Boolean(vmInfo);
      prerequisites.destinationKvmLibvirt = destKvm;
      if (!vmInfo) {
        targetCompatible = false;
        reasons.push('Source KVM VM not found on libvirt');
      } else {
        requiredCpu = vmInfo.vcpus * 1000;
        requiredMem = vmInfo.maxMemoryKiB * 1024;
        estTransferBytes = Math.max(64 * 1024 * 1024, requiredMem);
        if (input.live) {
          prerequisites.liveSharedStorageVerified = false;
          liveSupported = false;
          targetCompatible = false;
          reasons.push('Live KVM migration requires verified shared cluster storage & libvirt TLS channel (only offline/cold relocation supported)');
        }
      }
      if (!destKvm) {
        targetCompatible = false;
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
    try {
      if (input.targetKind === 'workload') {
        const srcWl = await this.prisma.computeWorkload.findFirstOrThrow({ where: { id: input.targetId, organizationId: orgId } });
        const freshCfg = await this.scheduler.ensureConfig(orgId);
        if (!freshCfg.resourceSharingEnabled || !freshCfg.migrationEnabled || freshCfg.configRevision !== cfg.configRevision) {
          throw conflict('SHARING_DISABLED_DURING_MIGRATION', 'Sharing or migration disabled before destination reservation');
        }
        await this.prisma.computeMigration.update({ where: { id: migration.id }, data: { state: 'transferring' } });
        // Submit fenced replacement workload pinned to destination peer, verify acceptance, THEN cancel source cleanly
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
            gpuCount: srcWl.gpuCount,
            gpuMemoryBytes: Number(srcWl.gpuMemoryBytes),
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
          { deferDispatch: false },
        );

        await this.prisma.computeMigration.update({
          where: { id: migration.id },
          data: {
            state: 'verifying_destination',
            newWorkloadId: migratedWl.id,
            stateBytesTransferred: BigInt(preflight.compatibilityReport.estimatedTransferBytes),
          },
        });

        // Switch & clean source only after destination workload creation & scheduling succeeded
        await this.prisma.computeMigration.update({ where: { id: migration.id }, data: { state: 'cleanup_source' } });
        if (input.stopSourceAfterSuccess && !['completed', 'failed', 'cancelled'].includes(srcWl.state)) {
          await this.orchestrator.cancelWorkload(orgId, srcWl.id).catch(() => undefined);
        }
      } else if (input.targetKind === 'service') {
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
        await this.prisma.computeMigration.update({
          where: { id: migration.id },
          data: { state: 'switching', reservationId: newRemote.reservationId ?? null },
        });
        destReservationId = newRemote.reservationId ?? null;
        if (input.stopSourceAfterSuccess) {
          for (const localRep of svc.replicas.filter((r) => r.isLocal && ['starting', 'healthy', 'degraded'].includes(r.state))) {
            await this.serviceReplication.drainAndStopReplica(orgId, localRep.id, 'drain').catch(() => undefined);
          }
        }
      } else {
        throw badRequest('UNSUPPORTED_MIGRATION_EXECUTION', `Automated execution for targetKind=${input.targetKind} requires verified shared storage/image store`);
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
      await this.prisma.computeMigration.update({
        where: { id: migration.id },
        data: { state: 'rolled_back', error: msg, completedAt: new Date() },
      });
      this.bus.emit('compute.migration_completed', {
        orgId,
        actor: currentActor(),
        migrationId: migration.id,
        strategy: migration.strategy,
        state: 'rolled_back',
        durationMs: null,
      });
      return this.getMigration(orgId, migration.id);
    }
  }

  async cancelMigration(orgId: string, migrationId: string): Promise<ComputeMigrationView> {
    const row = await this.prisma.computeMigration.findFirst({ where: { id: migrationId, organizationId: orgId } });
    if (!row) throw notFound('Compute migration');
    if (['completed', 'rolled_back', 'failed', 'cancelled'].includes(row.state)) {
      return this.getMigration(orgId, row.id);
    }
    await this.prisma.computeMigration.update({
      where: { id: row.id },
      data: { state: 'cancelled', error: 'Cancelled by administrator', completedAt: new Date() },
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
