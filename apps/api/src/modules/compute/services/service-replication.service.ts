import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { ComputeRegisteredServiceView, ComputeServiceReplicaView } from '@servix/types';
import type {
  RegisterComputeServiceInput,
  ScaleComputeServiceInput,
  UpdateComputeServiceInput,
} from '@servix/validation';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict, notFound, problem } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { Inject } from '@nestjs/common';
import { ENV, type Env } from '../../../config/env.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import type { AuthenticatedPeerContext } from '../../connect/shared/peer-auth.guard.js';
import { PeerClientService } from '../../connect/shared/peer-client.service.js';
import { GetComputePoolQuery } from '../capacity/queries/get-pool.query.js';
import { CreateComputeReservationCommand } from '../reservations/commands/create-reservation.command.js';
import { ReleaseComputeReservationCommand } from '../reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from '../reservations/commands/renew-reservation.command.js';
import { lockReservation } from '../reservations/reservation-access.js';
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';
import { ComputeWorkloadOrchestratorService } from '../workloads/workload-orchestrator.service.js';
import { ComputeServiceLoadBalancerService } from './service-load-balancer.service.js';

@Injectable()
export class ComputeServiceReplicationService implements OnModuleInit {
  private readonly secrets: SecretBox;
  private readonly log = new Logger('ServixComputeServices');
  private readonly lastSeenRequests = new Map<string, { count: number; at: number }>();
  private readonly serviceLocks = new Map<string, Promise<unknown>>();

  private withServiceLock<T>(serviceId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.serviceLocks.get(serviceId) ?? Promise.resolve();
    const cur = prev.catch(() => undefined).then(fn);
    this.serviceLocks.set(serviceId, cur);
    return cur.finally(() => {
      if (this.serviceLocks.get(serviceId) === cur) this.serviceLocks.delete(serviceId);
    });
  }

  constructor(
    @Inject(ENV) env: Env,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly scheduler: ComputeSchedulerService,
    private readonly poolQuery: GetComputePoolQuery,
    private readonly createReservation: CreateComputeReservationCommand,
    private readonly renewReservation: RenewComputeReservationCommand,
    private readonly releaseReservation: ReleaseComputeReservationCommand,
    private readonly loadBalancer: ComputeServiceLoadBalancerService,
    private readonly orchestrator: ComputeWorkloadOrchestratorService,
    private readonly peerClient: PeerClientService,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {
    this.secrets = new SecretBox(env);
  }

  onModuleInit() {
    this.orchestrator.registerPeriodicTickHook((orgId) => this.reconcileServicesTick(orgId));
  }

  async registerService(
    orgId: string,
    ownerUserId: string,
    input: RegisterComputeServiceInput,
  ): Promise<ComputeRegisteredServiceView> {
    if (input.stateOwnership !== 'shared_stateless') {
      throw problem(400, 'STATEFUL_SERVICE_REJECTED', 'Only explicitly stateless services may be registered for cooperative replication');
    }
    const identity = await this.identityService.ensureIdentity(orgId);
    const dup = await this.prisma.computeRegisteredService.findUnique({
      where: { organizationId_name: { organizationId: orgId, name: input.name } },
    });
    if (dup) throw conflict('SERVICE_EXISTS', `Registered compute service "${input.name}" already exists`);

    const envSealed = input.env && Object.keys(input.env).length ? this.secrets.seal(JSON.stringify(input.env)) : null;
    const svc = await this.prisma.computeRegisteredService.create({
      data: {
        organizationId: orgId,
        originInstallationId: identity.installationId,
        ownerUserId,
        name: input.name,
        description: input.description ?? null,
        enabled: true,
        image: input.image,
        imageDigest: input.imageDigest,
        servicePort: input.servicePort,
        healthCheckPath: input.healthCheckPath,
        command: input.command,
        arguments: input.arguments,
        envVarsEncrypted: envSealed,
        secretNames: input.secretNames,
        cpuMillicores: input.cpuMillicores,
        memoryBytes: BigInt(input.memoryBytes),
        minReplicas: input.minReplicas,
        maxReplicas: Math.max(input.minReplicas, input.maxReplicas),
        targetLatencyMs: input.targetLatencyMs,
        scaleOutCpuPct: input.scaleOutCpuPct,
        scaleOutCooldownSec: input.scaleOutCooldownSec,
        scaleInCooldownSec: input.scaleInCooldownSec,
        routingStrategy: input.routingStrategy,
        allowedDestinations: input.allowedDestinations,
        stateOwnership: input.stateOwnership,
      },
    });
    await this.loadBalancer.syncRoutingTable(orgId, svc.id);
    this.bus.emit('compute.service_registered', {
      orgId,
      actor: currentActor(),
      serviceId: svc.id,
      name: svc.name,
      image: svc.image,
    });
    return this.getService(orgId, svc.id);
  }

  async updateService(orgId: string, serviceId: string, input: UpdateComputeServiceInput): Promise<ComputeRegisteredServiceView> {
    const existing = await this.prisma.computeRegisteredService.findFirst({
      where: { id: serviceId, organizationId: orgId },
    });
    if (!existing) throw notFound('Registered compute service');

    await this.prisma.computeRegisteredService.update({
      where: { id: serviceId },
      data: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.minReplicas !== undefined ? { minReplicas: input.minReplicas } : {}),
        ...(input.maxReplicas !== undefined ? { maxReplicas: input.maxReplicas } : {}),
        ...(input.targetLatencyMs !== undefined ? { targetLatencyMs: input.targetLatencyMs } : {}),
        ...(input.scaleOutCpuPct !== undefined ? { scaleOutCpuPct: input.scaleOutCpuPct } : {}),
        ...(input.routingStrategy !== undefined ? { routingStrategy: input.routingStrategy } : {}),
        ...(input.allowedDestinations !== undefined ? { allowedDestinations: input.allowedDestinations } : {}),
      },
    });
    if (input.enabled === false) {
      return this.evaluateAndScale(orgId, serviceId, { desiredRemoteReplicas: 0, drainAction: 'drain' });
    }
    await this.loadBalancer.syncRoutingTable(orgId, serviceId);
    return this.getService(orgId, serviceId);
  }

  /**
   * Evaluate scaling demand & capacity and scale out local or authorized peer replicas
   * (or gracefully drain excess/disabled replicas).
   */
  async evaluateAndScale(
    orgId: string,
    serviceId: string,
    input: ScaleComputeServiceInput,
  ): Promise<ComputeRegisteredServiceView> {
    return this.withServiceLock(serviceId, async () => {
      const [svc, cfg, identity, pool] = await Promise.all([
        this.prisma.computeRegisteredService.findFirst({
          where: { id: serviceId, organizationId: orgId },
          include: { replicas: true },
        }),
        this.scheduler.ensureConfig(orgId),
        this.identityService.ensureIdentity(orgId),
        this.poolQuery.runForOrg(orgId, { refreshPeers: true }),
      ]);
      if (!svc) throw notFound('Registered compute service');

      const activeLocal = svc.replicas.filter((r) => r.isLocal && ['starting', 'healthy', 'degraded'].includes(r.state));
      const activeRemote = svc.replicas.filter((r) => !r.isLocal && ['starting', 'healthy', 'degraded'].includes(r.state));

      if (!svc.enabled) {
        for (const r of [...activeRemote, ...activeLocal]) {
          await this.drainAndStopReplica(orgId, r.id, input.drainAction);
        }
        await this.loadBalancer.syncRoutingTable(orgId, svc.id);
        return this.getService(orgId, svc.id);
      }

      // Scale out local primary replica first if below minReplicas and none locally running
      if (activeLocal.length === 0 && svc.minReplicas >= 1) {
        await this.launchLocalReplica(orgId, svc.id, identity.installationId, svc, true);
      }

      const highDemand =
        (input.demandLatencyMs != null && input.demandLatencyMs > svc.targetLatencyMs) ||
        (input.demandCpuPct != null && input.demandCpuPct >= svc.scaleOutCpuPct) ||
        (input.requestBacklog != null && input.requestBacklog > 0);

      const desiredRemote = input.desiredRemoteReplicas ?? (highDemand ? Math.min(svc.maxReplicas - Math.max(1, activeLocal.length), activeRemote.length + 1) : 0);

      // Master sharing switch & opt-in serviceReplicationEnabled gate remote scaling strictly
      if (!cfg.resourceSharingEnabled || !cfg.serviceReplicationEnabled || desiredRemote < activeRemote.length) {
        const toDrain = !cfg.resourceSharingEnabled || !cfg.serviceReplicationEnabled
          ? activeRemote
          : activeRemote.slice(0, activeRemote.length - desiredRemote);
        for (const r of toDrain) {
          await this.drainAndStopReplica(orgId, r.id, input.drainAction);
        }
        await this.loadBalancer.syncRoutingTable(orgId, svc.id);
        return this.getService(orgId, svc.id);
      }

      if (desiredRemote > activeRemote.length && cfg.resourceSharingEnabled && cfg.serviceReplicationEnabled) {
        const needed = desiredRemote - activeRemote.length;
        const eligiblePeers = pool.nodes.filter(
          (n) =>
            !n.isLocal &&
            n.connectionState === 'online' &&
            !n.stale &&
            n.contributionEnabled &&
            n.enforcementSupported &&
            ['normal', 'recovering'].includes(n.protectionState) &&
            n.capacity?.eligible &&
            n.capacity.eligibleCpuMillicores >= svc.cpuMillicores &&
            n.capacity.eligibleMemoryBytes >= Number(svc.memoryBytes) &&
            (svc.allowedDestinations.length === 0 || svc.allowedDestinations.includes(n.installationId)) &&
            n.inventory?.capabilities.dockerIsolationSupported,
        );

        for (const peerNode of eligiblePeers.slice(0, needed)) {
          await this.launchRemoteReplica(orgId, svc, identity, peerNode.installationId, peerNode.peerId!, cfg.configRevision).catch(
            () => undefined,
          );
        }
      }

      await this.prisma.computeRegisteredService.update({
        where: { id: svc.id },
        data: { lastScaledAt: new Date() },
      });
      await this.loadBalancer.syncRoutingTable(orgId, svc.id);
      return this.getService(orgId, svc.id);
    });
  }

  private async launchLocalReplica(
    orgId: string,
    serviceId: string,
    installationId: string,
    svc: {
      id: string;
      image: string;
      imageDigest: string;
      servicePort: number;
      healthCheckPath: string;
      command: string[];
      arguments: string[];
      cpuMillicores: number;
      memoryBytes: bigint;
      envVarsEncrypted: string | null;
    },
    selfOrigin: boolean,
  ): Promise<void> {
    const resv = await this.createReservation.execute({
      orgId,
      requestingInstallationId: installationId,
      selfOrigin,
      input: {
        idempotencyKey: `svc-local-${svc.id}-${randomUUID().slice(0, 12)}`,
        workloadCategory: 'service_replica',
        runtime: 'docker',
        cpuMillicores: svc.cpuMillicores,
        memoryBytes: Number(svc.memoryBytes),
        storageBytes: 32 * 1024 * 1024,
        pidsLimit: 64,
        gpuCount: 0,
        gpuMemoryBytes: 0,
        leaseSeconds: 600,
      },
    });
    if (resv.state === 'rejected') return;

    const alloc = await this.prisma.computeAllocation.create({
      data: {
        organizationId: orgId,
        reservationId: resv.id,
        installationId,
        runtime: 'docker',
        workloadCategory: 'service_replica',
        state: 'preparing',
        cleanupStatus: 'pending',
      },
    });

    const env = svc.envVarsEncrypted
      ? (JSON.parse(this.secrets.open(svc.envVarsEncrypted)) as Record<string, string>)
      : undefined;

    try {
      await this.hostAgent.post('/v1/compute/workloads/prepare', {
        allocationId: alloc.id,
        reservationId: resv.id,
        leaseExpiresAt: Date.now() + 580_000,
        leaseSeq: 1,
        servicePort: svc.servicePort,
        image: svc.image,
        imageDigest: svc.imageDigest,
        command: svc.command,
        arguments: svc.arguments,
        env,
        selfOrigin,
        cpuMillicores: svc.cpuMillicores,
        memoryBytes: Number(svc.memoryBytes),
        maxStorageBytes: 32 * 1024 * 1024,
        pidsLimit: 64,
        maxDurationSec: 3600,
        maxLogBytes: 65_536,
      });
      const started = await this.hostAgent.post<{ hostPort?: number }>('/v1/compute/workloads/start', {
        allocationId: alloc.id,
      });
      const port = started.hostPort ?? null;
      let healthy = false;
      if (port) {
        for (let attempt = 0; attempt < 10; attempt++) {
          const h = await this.loadBalancer
            .localLoopbackRequest('127.0.0.1', port, 'GET', svc.healthCheckPath)
            .catch(() => null);
          if (h && h.statusCode >= 200 && h.statusCode < 400) {
            healthy = true;
            break;
          }
          await new Promise((r) => setTimeout(r, 150));
        }
      }

      const replica = await this.prisma.computeServiceReplica.create({
        data: {
          organizationId: orgId,
          serviceId: svc.id,
          installationId,
          isLocal: true,
          reservationId: resv.id,
          allocationId: alloc.id,
          endpointHost: '127.0.0.1',
          endpointPort: port,
          state: healthy ? 'healthy' : 'degraded',
          healthStatus: healthy ? 'healthy' : 'unhealthy',
          weight: 100,
          lastHealthCheckAt: new Date(),
        },
      });
      await this.prisma.computeReservation.update({ where: { id: resv.id }, data: { state: 'active' } });
      await this.prisma.computeAllocation.update({ where: { id: alloc.id }, data: { state: 'running' } });

      this.bus.emit('compute.replica_scaled', {
        orgId,
        actor: currentActor(),
        serviceId: svc.id,
        replicaId: replica.id,
        installationId,
        action: 'scale_out',
        reason: 'Local primary replica launched & health verified',
      });
    } catch {
      await this.releaseReservation.executeInternal(resv.id, orgId).catch(() => undefined);
    }
  }

  private async launchRemoteReplica(
    orgId: string,
    svc: {
      id: string;
      image: string;
      imageDigest: string;
      servicePort: number;
      healthCheckPath: string;
      command: string[];
      arguments: string[];
      cpuMillicores: number;
      memoryBytes: bigint;
    },
    identity: { installationId: string; organizationId: string },
    peerInstallationId: string,
    peerId: string,
    configRevision: number,
  ): Promise<void> {
    const peer = await this.prisma.connectPeer.findUnique({ where: { id: peerId } });
    if (!peer || peer.trustStatus !== 'trusted') return;

    const resvRes = await this.peerClient.callTrustedPeer<{ id: string; state: string }>({
      identity: identity as never,
      peer,
      method: 'POST',
      path: '/api/v1/connect/peer/compute/reservations',
      body: {
        idempotencyKey: `svc-rep-${svc.id}-${peerInstallationId}-${randomUUID().slice(0, 8)}`,
        workloadCategory: 'service_replica',
        runtime: 'docker',
        cpuMillicores: svc.cpuMillicores,
        memoryBytes: Number(svc.memoryBytes),
        storageBytes: 32 * 1024 * 1024,
        pidsLimit: 64,
        gpuCount: 0,
        gpuMemoryBytes: 0,
        leaseSeconds: 600,
      },
      timeoutMs: 8_000,
    });
    if (!resvRes.data || resvRes.data.state !== 'accepted') return;

    const started = await this.peerClient.callTrustedPeer<{
      replicaId: string;
      allocationId: string;
      healthy: boolean;
      endpointPort: number | null;
    }>({
      identity: identity as never,
      peer,
      method: 'POST',
      path: '/api/v1/connect/peer/compute/services/replicas',
      body: {
        serviceId: svc.id,
        reservationId: resvRes.data.id,
        image: svc.image,
        imageDigest: svc.imageDigest,
        servicePort: svc.servicePort,
        healthCheckPath: svc.healthCheckPath,
        command: svc.command,
        arguments: svc.arguments,
        cpuMillicores: svc.cpuMillicores,
        memoryBytes: Number(svc.memoryBytes),
      },
      timeoutMs: 25_000,
    });

    if (!started.data?.replicaId) {
      await this.peerClient.callTrustedPeer({
        identity: identity as never,
        peer,
        method: 'POST',
        path: `/api/v1/connect/peer/compute/reservations/${resvRes.data.id}/release`,
        body: {},
        timeoutMs: 6_000,
      }).catch(() => undefined);
      return;
    }

    await this.prisma.computeServiceReplica.create({
      data: {
        id: started.data.replicaId,
        organizationId: orgId,
        serviceId: svc.id,
        installationId: peerInstallationId,
        peerId,
        isLocal: false,
        reservationId: resvRes.data.id,
        allocationId: started.data.allocationId,
        endpointHost: peer.primaryAddress,
        endpointPort: started.data.endpointPort,
        state: started.data.healthy ? 'healthy' : 'degraded',
        healthStatus: started.data.healthy ? 'healthy' : 'unhealthy',
        weight: 80,
        configRevision,
        lastHealthCheckAt: new Date(),
      },
    });
    this.bus.emit('compute.replica_scaled', {
      orgId,
      actor: currentActor(),
      serviceId: svc.id,
      replicaId: started.data.replicaId,
      installationId: peerInstallationId,
      action: 'scale_out',
      reason: `Remote replica started on ${peer.displayName}`,
    });
  }

  /** Peer endpoint handler: deploy a bounded isolated container replica under a validated reservation. */
  async handlePeerStartReplica(
    ctx: AuthenticatedPeerContext,
    body: {
      serviceId: string;
      reservationId: string;
      image: string;
      imageDigest: string;
      servicePort: number;
      healthCheckPath: string;
      command: string[];
      arguments: string[];
      cpuMillicores: number;
      memoryBytes: number;
      expectedConfigRevision?: number;
    },
  ) {
    if (!ctx.peer.inboundPermissions.includes('compute:services:manage')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:services:manage permission');
    }
    const orgId = ctx.identity.organizationId;
    const [cfg, policy] = await Promise.all([
      this.scheduler.ensureConfig(orgId),
      this.prisma.computeContributionPolicy.findUniqueOrThrow({ where: { organizationId: orgId } }),
    ]);
    if (!cfg.resourceSharingEnabled || !cfg.serviceReplicationEnabled || !policy.enabled || policy.emergencyStopActive) {
      throw problem(403, 'RESOURCE_SHARING_DISABLED', 'Destination service replication or resource sharing is disabled');
    }
    if (body.expectedConfigRevision != null && body.expectedConfigRevision !== cfg.configRevision) {
      throw conflict('SHARING_REVISION_STALE', 'Sharing config revision changed');
    }

    const resv = await this.prisma.$transaction(async (tx) => {
      const r = await lockReservation(tx, body.reservationId, orgId);
      if (!r || r.requestingInstallationId !== ctx.peer.peerInstallationId || r.state !== 'accepted') {
        throw conflict('RESERVATION_NOT_READY', 'Reservation is missing or not accepted');
      }
      await tx.computeReservation.update({ where: { id: r.id }, data: { state: 'active' } });
      return r;
    });

    const replicaId = randomUUID();
    const alloc = await this.prisma.computeAllocation.create({
      data: {
        organizationId: orgId,
        reservationId: resv.id,
        installationId: ctx.identity.installationId,
        runtime: 'docker',
        workloadCategory: 'service_replica',
        executionIdentity: replicaId,
        state: 'preparing',
        cleanupStatus: 'pending',
      },
    });
    await this.hostAgent.post('/v1/compute/workloads/prepare', {
      allocationId: alloc.id,
      reservationId: resv.id,
      leaseExpiresAt: resv.expiresAt.getTime(),
      leaseSeq: 1,
      expectedConfigRevision: cfg.configRevision,
      servicePort: body.servicePort,
      image: body.image,
      imageDigest: body.imageDigest,
      command: body.command,
      arguments: body.arguments,
      cpuMillicores: resv.cpuMillicores,
      memoryBytes: Number(resv.memoryBytes),
      maxStorageBytes: Number(resv.storageBytes),
      pidsLimit: resv.pidsLimit,
      maxDurationSec: 3600,
      maxLogBytes: 65_536,
    });
    const started = await this.hostAgent.post<{ hostPort?: number }>('/v1/compute/workloads/start', {
      allocationId: alloc.id,
    });
    const port = started.hostPort ?? null;
    let healthy = false;
    if (port) {
      for (let i = 0; i < 10; i++) {
        const h = await this.loadBalancer
          .localLoopbackRequest('127.0.0.1', port, 'GET', body.healthCheckPath)
          .catch(() => null);
        if (h && h.statusCode >= 200 && h.statusCode < 400) {
          healthy = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    await this.prisma.computeAllocation.update({ where: { id: alloc.id }, data: { state: 'running' } });

    return {
      replicaId,
      allocationId: alloc.id,
      healthy,
      endpointPort: port,
    };
  }

  /** Peer endpoint handler: forward L7 HTTP traffic into a specific healthy replica owned by requesting peer. */
  async handlePeerForwardRequest(
    ctx: AuthenticatedPeerContext,
    replicaId: string,
    payload: { path: string; method: string; body?: unknown; headers?: Record<string, string> },
  ) {
    if (!ctx.peer.inboundPermissions.includes('compute:services:route')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:services:route permission');
    }
    const orgId = ctx.identity.organizationId;
    const cfg = await this.scheduler.ensureConfig(orgId);
    if (!cfg.resourceSharingEnabled || !cfg.serviceLoadBalancingEnabled) {
      throw problem(403, 'RESOURCE_SHARING_DISABLED', 'Service load balancing or resource sharing is disabled');
    }
    const alloc = await this.prisma.computeAllocation.findFirst({
      where: {
        organizationId: orgId,
        state: 'running',
        workloadCategory: 'service_replica',
        executionIdentity: replicaId,
        reservation: { requestingInstallationId: ctx.peer.peerInstallationId },
      },
    });
    if (!alloc) throw notFound('Hosted service replica');
    const st = await this.hostAgent.get<{ state: string; hostPort?: number }>(
      `/v1/compute/workloads/status?allocationId=${encodeURIComponent(alloc.id)}`,
    );
    if (!st.hostPort) throw problem(503, 'REPLICA_PORT_UNAVAILABLE', `Replica ${replicaId} has no listening port`);
    return this.loadBalancer.localLoopbackRequest('127.0.0.1', st.hostPort, payload.method, payload.path, payload.body, payload.headers);
  }

  /**
   * Autonomous reconciliation loop: checks active replica health, renews leases before expiry,
   * cleans up crashed/stopped replicas, evaluates sliding demand (RPS/latency/connections),
   * and performs cooldown-bounded automatic scale-out & scale-in.
   */
  async reconcileServicesTick(orgId: string): Promise<void> {
    const [services, cfg, identity] = await Promise.all([
      this.prisma.computeRegisteredService.findMany({
        where: { organizationId: orgId },
        include: { replicas: true },
      }),
      this.scheduler.ensureConfig(orgId),
      this.identityService.ensureIdentity(orgId),
    ]);
    if (!services.length) return;

    const nowMs = Date.now();
    for (const svc of services) {
      if (this.serviceLocks.has(svc.id)) continue;
      let tableDirty = false;
      const activeReplicas = svc.replicas.filter((r) => ['starting', 'healthy', 'degraded'].includes(r.state));
      if (!svc.enabled) {
        if (activeReplicas.length > 0) {
          await this.evaluateAndScale(orgId, svc.id, { desiredRemoteReplicas: 0, drainAction: 'drain' }).catch(() => undefined);
        }
        continue;
      }

      for (const rep of activeReplicas) {
        // Renew lease proactively when expiry is < 180s away
        if (rep.reservationId) {
          const resv = await this.prisma.computeReservation.findUnique({ where: { id: rep.reservationId } });
          if (resv && resv.state === 'active' && resv.expiresAt.getTime() - nowMs < 180_000) {
            if (rep.isLocal) {
              const renewed = await this.renewReservation.execute(rep.reservationId, { leaseSeconds: 600 }).catch(() => null);
              if (renewed && rep.allocationId) {
                await this.hostAgent
                  .post('/v1/compute/workloads/renew-lease', {
                    allocationId: rep.allocationId,
                    leaseExpiresAt: Date.parse(renewed.expiresAt),
                  })
                  .catch(() => undefined);
              }
            } else if (rep.peerId) {
              const peer = await this.prisma.connectPeer.findUnique({ where: { id: rep.peerId } });
              if (peer && peer.trustStatus === 'trusted') {
                await this.peerClient
                  .callTrustedPeer({
                    identity,
                    peer,
                    method: 'POST',
                    path: `/api/v1/connect/peer/compute/reservations/${rep.reservationId}/renew`,
                    body: { leaseSeconds: 600 },
                    timeoutMs: 5_000,
                  })
                  .catch(() => undefined);
              }
            }
          }
        }

        // Probe replica health & detect crashed containers
        let probeHealthy = false;
        let probeLatencyMs: number | null = null;
        const pStart = performance.now();
        if (rep.isLocal && rep.endpointPort) {
          const st = rep.allocationId
            ? await this.hostAgent
                .get<{ state: string }>(`/v1/compute/workloads/status?allocationId=${encodeURIComponent(rep.allocationId)}`)
                .catch(() => null)
            : null;
          if (!st || st.state === 'exited' || st.state === 'reconciling') {
            await this.drainAndStopReplica(orgId, rep.id, 'reclaim').catch(() => undefined);
            tableDirty = true;
            continue;
          }
          const h = await this.loadBalancer
            .localLoopbackRequest('127.0.0.1', rep.endpointPort, 'GET', svc.healthCheckPath)
            .catch(() => null);
          if (h && h.statusCode >= 200 && h.statusCode < 400) {
            probeHealthy = true;
            probeLatencyMs = Math.max(1, Math.round(performance.now() - pStart));
          }
        } else if (!rep.isLocal && rep.peerId) {
          const peer = await this.prisma.connectPeer.findUnique({ where: { id: rep.peerId } });
          if (peer && peer.trustStatus === 'trusted' && peer.availabilityStatus === 'online') {
            const h = await this.peerClient
              .callTrustedPeer<{ statusCode: number }>({
                identity,
                peer,
                method: 'POST',
                path: `/api/v1/connect/peer/compute/services/${rep.id}/forward`,
                body: { path: svc.healthCheckPath, method: 'GET' },
                timeoutMs: 5_000,
              })
              .catch(() => null);
            if (h?.data && h.data.statusCode >= 200 && h.data.statusCode < 400) {
              probeHealthy = true;
              probeLatencyMs = Math.max(1, Math.round(performance.now() - pStart));
            }
          }
        }

        const nextState = probeHealthy ? 'healthy' : 'degraded';
        const nextHealth = probeHealthy ? 'healthy' : 'unhealthy';
        if (nextState !== rep.state || nextHealth !== rep.healthStatus || probeLatencyMs != null) {
          await this.prisma.computeServiceReplica.update({
            where: { id: rep.id },
            data: {
              state: nextState,
              healthStatus: nextHealth,
              ...(probeLatencyMs != null
                ? {
                    avgLatencyMs:
                      rep.avgLatencyMs == null
                        ? probeLatencyMs
                        : Math.round((rep.avgLatencyMs * 0.7 + probeLatencyMs * 0.3) * 10) / 10,
                  }
                : {}),
              lastHealthCheckAt: new Date(),
            },
          });
          if (nextState !== rep.state) tableDirty = true;
        }
      }

      // Evaluate autonomous scaling demand & cooldowns
      const totalReqs = svc.replicas.reduce((s, r) => s + r.requestsServed, 0);
      const prevSample = this.lastSeenRequests.get(svc.id);
      const rps =
        prevSample && nowMs > prevSample.at
          ? ((totalReqs - prevSample.count) * 1000) / (nowMs - prevSample.at)
          : 0;
      this.lastSeenRequests.set(svc.id, { count: totalReqs, at: nowMs });

      const activeLocal = activeReplicas.filter((r) => r.isLocal);
      const activeRemote = activeReplicas.filter((r) => !r.isLocal);
      const activeConns = activeReplicas.reduce((s, r) => s + r.activeConnections, 0);
      const lats = activeReplicas.map((r) => r.avgLatencyMs).filter((x): x is number => x != null);
      const meanLat = lats.length ? lats.reduce((a, b) => a + b, 0) / lats.length : 0;

      const needsRemoteDrain = (!svc.enabled || !cfg.resourceSharingEnabled || !cfg.serviceReplicationEnabled) && activeRemote.length > 0;
      const needsLocalRestore = svc.enabled && activeLocal.length < svc.minReplicas;
      const highDemand = svc.enabled && (meanLat > svc.targetLatencyMs || activeConns >= Math.max(2, activeReplicas.length * 2) || rps >= 5);
      const lastScaledAtMs = svc.lastScaledAt?.getTime() ?? 0;

      if (needsRemoteDrain) {
        await this.evaluateAndScale(orgId, svc.id, { desiredRemoteReplicas: 0, drainAction: 'drain' }).catch(() => undefined);
        tableDirty = true;
      } else if (needsLocalRestore) {
        await this.evaluateAndScale(orgId, svc.id, { drainAction: 'drain' }).catch(() => undefined);
        this.bus.emit('compute.service_auto_scaled', {
          orgId,
          actor: currentActor(),
          serviceId: svc.id,
          action: 'recover',
          reason: 'Restored missing minReplicas locally',
          activeReplicas: activeReplicas.length,
        });
        tableDirty = true;
      } else if (
        highDemand &&
        cfg.resourceSharingEnabled &&
        cfg.serviceReplicationEnabled &&
        activeLocal.length + activeRemote.length < svc.maxReplicas &&
        nowMs - lastScaledAtMs >= svc.scaleOutCooldownSec * 1000
      ) {
        await this.evaluateAndScale(orgId, svc.id, {
          demandLatencyMs: meanLat || svc.targetLatencyMs + 10,
          requestBacklog: activeConns + 1,
          drainAction: 'drain',
        }).catch(() => undefined);
        this.bus.emit('compute.service_auto_scaled', {
          orgId,
          actor: currentActor(),
          serviceId: svc.id,
          action: 'scale_out',
          reason: `Autonomous scale-out (latency=${Math.round(meanLat)}ms, conns=${activeConns}, rps=${rps.toFixed(1)})`,
          activeReplicas: activeLocal.length + activeRemote.length,
        });
        tableDirty = true;
      } else if (
        !highDemand &&
        activeRemote.length > 0 &&
        meanLat <= svc.targetLatencyMs * 0.6 &&
        activeConns === 0 &&
        nowMs - lastScaledAtMs >= svc.scaleInCooldownSec * 1000
      ) {
        await this.evaluateAndScale(orgId, svc.id, {
          desiredRemoteReplicas: Math.max(0, activeRemote.length - 1),
          drainAction: 'drain',
        }).catch(() => undefined);
        this.bus.emit('compute.service_auto_scaled', {
          orgId,
          actor: currentActor(),
          serviceId: svc.id,
          action: 'scale_in',
          reason: 'Autonomous scale-in after demand normalized',
          activeReplicas: activeLocal.length + activeRemote.length - 1,
        });
        tableDirty = true;
      }

      if (tableDirty) {
        await this.loadBalancer.syncRoutingTable(orgId, svc.id).catch(() => undefined);
      }
    }
  }

  async drainAndStopReplica(orgId: string, replicaId: string, mode: 'drain' | 'reclaim' = 'drain'): Promise<void> {
    const rep = await this.prisma.computeServiceReplica.findFirst({
      where: { id: replicaId, organizationId: orgId },
    });
    if (!rep) return;

    await this.prisma.computeServiceReplica.update({
      where: { id: rep.id },
      data: { state: 'draining', weight: 0 },
    });
    await this.loadBalancer.syncRoutingTable(orgId, rep.serviceId).catch(() => undefined);

    if (mode === 'drain') {
      const deadline = Date.now() + 3_000;
      while (Date.now() < deadline) {
        const fresh = await this.prisma.computeServiceReplica.findUnique({ where: { id: rep.id } });
        if (!fresh || fresh.activeConnections <= 0) break;
        await new Promise((r) => setTimeout(r, 100));
      }
    }

    if (rep.isLocal && rep.reservationId) {
      await this.releaseReservation.executeInternal(rep.reservationId, orgId).catch(() => undefined);
    } else if (!rep.isLocal && rep.peerId && rep.reservationId) {
      const [identity, peer] = await Promise.all([
        this.identityService.ensureIdentity(orgId),
        this.prisma.connectPeer.findUnique({ where: { id: rep.peerId } }),
      ]);
      if (peer) {
        await this.peerClient.callTrustedPeer({
          identity,
          peer,
          method: 'POST',
          path: `/api/v1/connect/peer/compute/reservations/${rep.reservationId}/release`,
          body: {},
          timeoutMs: 8_000,
        }).catch(() => undefined);
      }
    }

    await this.prisma.computeServiceReplica.update({
      where: { id: rep.id },
      data: { state: mode === 'reclaim' ? 'reclaimed' : 'stopped', healthStatus: 'unhealthy' },
    });
    this.bus.emit('compute.replica_scaled', {
      orgId,
      actor: currentActor(),
      serviceId: rep.serviceId,
      replicaId: rep.id,
      installationId: rep.installationId,
      action: mode,
      reason: `Replica gracefully ${mode === 'reclaim' ? 'reclaimed' : 'drained and stopped'}`,
    });
  }

  async listServices(orgId: string): Promise<ComputeRegisteredServiceView[]> {
    const [rows, nodes] = await Promise.all([
      this.prisma.computeRegisteredService.findMany({
        where: { organizationId: orgId },
        include: { replicas: { orderBy: { createdAt: 'desc' } }, routingState: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.computeNodeInventory.findMany({
        where: { organizationId: orgId },
        select: { installationId: true, serverName: true },
      }),
    ]);
    const nameMap = new Map(nodes.map((n) => [n.installationId, n.serverName]));
    return rows.map((r) => this.mapService(r, nameMap));
  }

  async getService(orgId: string, serviceId: string): Promise<ComputeRegisteredServiceView> {
    const [row, nodes] = await Promise.all([
      this.prisma.computeRegisteredService.findFirst({
        where: { id: serviceId, organizationId: orgId },
        include: { replicas: { orderBy: { createdAt: 'desc' } }, routingState: true },
      }),
      this.prisma.computeNodeInventory.findMany({
        where: { organizationId: orgId },
        select: { installationId: true, serverName: true },
      }),
    ]);
    if (!row) throw notFound('Registered compute service');
    return this.mapService(row, new Map(nodes.map((n) => [n.installationId, n.serverName])));
  }

  private mapService(
    r: {
      id: string;
      name: string;
      description: string | null;
      enabled: boolean;
      image: string;
      imageDigest: string;
      servicePort: number;
      healthCheckPath: string;
      command: string[];
      arguments: string[];
      cpuMillicores: number;
      memoryBytes: bigint;
      minReplicas: number;
      maxReplicas: number;
      targetLatencyMs: number;
      scaleOutCpuPct: number;
      scaleInCooldownSec: number;
      scaleOutCooldownSec: number;
      routingStrategy: string;
      allowedDestinations: string[];
      secretNames: string[];
      lastScaledAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      replicas: Array<{
        id: string;
        serviceId: string;
        installationId: string;
        isLocal: boolean;
        reservationId: string | null;
        allocationId: string | null;
        endpointHost: string;
        endpointPort: number | null;
        state: string;
        healthStatus: string;
        weight: number;
        activeConnections: number;
        requestsServed: number;
        errorCount: number;
        avgLatencyMs: number | null;
        lastHealthCheckAt: Date | null;
        createdAt: Date;
      }>;
      routingState: {
        serviceId: string;
        revision: number;
        backendKind: string;
        healthyEndpoints: unknown;
        drainingEndpoints: string[];
        haproxyConfigPreview: string;
        updatedAt: Date;
      } | null;
    },
    nameMap: Map<string, string>,
  ): ComputeRegisteredServiceView {
    const active = r.replicas.filter((rep) => ['starting', 'healthy', 'degraded'].includes(rep.state));
    const healthy = r.replicas.filter((rep) => rep.state === 'healthy' && rep.healthStatus === 'healthy');
    const draining = r.replicas.filter((rep) => rep.state === 'draining');
    const lats = active.map((a) => a.avgLatencyMs).filter((v): v is number => v != null);
    const avgLatency = lats.length ? Math.round((lats.reduce((a, b) => a + b, 0) / lats.length) * 10) / 10 : null;

    return {
      id: r.id,
      name: r.name,
      description: r.description,
      enabled: r.enabled,
      image: r.image,
      imageDigest: r.imageDigest,
      servicePort: r.servicePort,
      healthCheckPath: r.healthCheckPath,
      command: r.command,
      arguments: r.arguments,
      cpuMillicores: r.cpuMillicores,
      memoryBytes: Number(r.memoryBytes),
      minReplicas: r.minReplicas,
      maxReplicas: r.maxReplicas,
      targetLatencyMs: r.targetLatencyMs,
      scaleOutCpuPct: r.scaleOutCpuPct,
      scaleInCooldownSec: r.scaleInCooldownSec,
      scaleOutCooldownSec: r.scaleOutCooldownSec,
      routingStrategy: r.routingStrategy as ComputeRegisteredServiceView['routingStrategy'],
      allowedDestinations: r.allowedDestinations,
      secretNames: r.secretNames,
      activeReplicaCount: active.length,
      healthyReplicaCount: healthy.length,
      drainingReplicaCount: draining.length,
      totalRoutedRequests: r.replicas.reduce((s, rep) => s + rep.requestsServed, 0),
      totalRoutedErrors: r.replicas.reduce((s, rep) => s + rep.errorCount, 0),
      avgResponseLatencyMs: avgLatency,
      lastScaledAt: r.lastScaledAt ? r.lastScaledAt.toISOString() : null,
      replicas: r.replicas.map(
        (rep): ComputeServiceReplicaView => ({
          id: rep.id,
          serviceId: rep.serviceId,
          installationId: rep.installationId,
          serverName: nameMap.get(rep.installationId) ?? null,
          isLocal: rep.isLocal,
          reservationId: rep.reservationId,
          allocationId: rep.allocationId,
          endpointHost: rep.endpointHost,
          endpointPort: rep.endpointPort,
          state: rep.state as ComputeServiceReplicaView['state'],
          healthStatus: rep.healthStatus as ComputeServiceReplicaView['healthStatus'],
          weight: rep.weight,
          activeConnections: rep.activeConnections,
          requestsServed: rep.requestsServed,
          errorCount: rep.errorCount,
          avgLatencyMs: rep.avgLatencyMs,
          lastHealthCheckAt: rep.lastHealthCheckAt ? rep.lastHealthCheckAt.toISOString() : null,
          createdAt: rep.createdAt.toISOString(),
        }),
      ),
      routingState: r.routingState
        ? {
            serviceId: r.routingState.serviceId,
            revision: r.routingState.revision,
            backendKind: r.routingState.backendKind as 'servix_l7_builtin' | 'haproxy_exported',
            localPreferred: r.routingStrategy === 'local_preferred',
            healthyEndpoints: Array.isArray(r.routingState.healthyEndpoints)
              ? (r.routingState.healthyEndpoints as ComputeRegisteredServiceView['routingState'] extends infer T
                  ? T extends { healthyEndpoints: infer H }
                    ? H
                    : never
                  : never)
              : [],
            drainingEndpoints: r.routingState.drainingEndpoints,
            haproxyConfigPreview: r.routingState.haproxyConfigPreview,
            updatedAt: r.routingState.updatedAt.toISOString(),
          }
        : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}
