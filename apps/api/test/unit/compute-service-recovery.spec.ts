// Author: RAUSHAN KUMAR CHAUDHARY
import { expect, it, vi } from 'vitest';
import { ComputeServiceReplicationService } from '../../src/modules/compute/services/service-replication.service.js';

function replicas() {
  const common = {
    state: 'healthy',
    activeConnections: 0,
    requestsServed: 0,
    healthStatus: 'healthy',
  };
  const svc = {
    id: 'svc',
    enabled: true,
    minReplicas: 2,
    allowedDestinations: [],
    maxReplicas: 3,
    targetLatencyMs: 300,
    scaleInCooldownSec: 1,
    replicas: [
      { ...common, id: 'local', endpointPort: 8080, allocationId: 'la', isLocal: true },
      {
        ...common,
        id: 'remote',
        peerId: 'b',
        reservationId: 'r',
        allocationId: 'ra',
        isLocal: false,
      },
    ],
  };
  const controller = Object.assign(Object.create(ComputeServiceReplicationService.prototype), {
    serviceLocks: new Map(),
    lastSeenRequests: new Map(),
    bus: { emit: vi.fn() },
    log: { warn: vi.fn() },
    scheduler: {
      ensureConfig: async () => ({ resourceSharingEnabled: true, serviceReplicationEnabled: true, mode: 'balanced_execution', consumptionEnabled: true, automaticSchedulingEnabled: true, allowedProviders: [] }),
    },
    identityService: { ensureIdentity: async () => ({}) },
    poolQuery: { runForOrg: async () => ({ nodes: [] }) },
    prisma: {
      computeRegisteredService: {
        findMany: async () => [svc],
        findFirst: async () => svc,
        update: vi.fn(),
      },
      computeServiceReplica: { update: vi.fn(), updateMany: vi.fn() },
      computeReservation: { findUnique: async () => null },
      connectPeer: {
        findUnique: async () => ({ trustStatus: 'trusted', availabilityStatus: 'online' }),
      },
    },
    peerClient: {
      callTrustedPeer: vi.fn(async ({ path }) => ({
        data: path.endsWith('/renew')
          ? {
              id: 'r',
              state: 'active',
              allocation: { id: 'ra' },
              expiresAt: new Date(Date.now() + 600000).toISOString(),
            }
          : { statusCode: 200 },
      })),
    },
    hostAgent: { get: async () => ({ state: 'running' }) },
    launchLocalReplica: vi.fn(),
    drainAndStopReplica: vi.fn(),
    getService: async () => svc,
    loadBalancer: {
      syncRoutingTable: vi.fn().mockResolvedValue(undefined),
      localLoopbackRequest: async () => ({ statusCode: 200 }),
    },
  });
  let tail = Promise.resolve();
  const held = new Set<string>();
  controller.prisma.$transaction = (fn: (db: unknown) => Promise<void>) => {
    const result = tail.then(() => fn(controller.prisma));
    tail = result.catch(() => undefined);
    return result;
  };
  controller.prisma.$executeRaw = vi.fn();
  controller.prisma.computeSchedulerConfig = { findUnique: controller.scheduler.ensureConfig };
  Object.assign(controller.prisma.computeServiceReplica, {
    count: async () => svc.replicas.length + held.size,
    create: async ({ data }: { data: { reservationId: string } }) => {
      held.add(data.reservationId);
      return { id: data.reservationId };
    },
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  });
  return { controller, svc };
}

it('renews a remote replica without looking for its reservation on the origin', async () => {
  const { controller } = replicas();
  await controller.reconcileServicesTick('org');
  expect(controller.prisma.computeServiceReplica.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      data: { leaseExpiresAt: expect.any(Date) },
    }),
  );
  expect(controller.peerClient.callTrustedPeer).toHaveBeenCalledWith(
    expect.objectContaining({
      path: '/api/v1/connect/peer/compute/reservations/r/renew',
    }),
  );
});

it('keeps the joint healthy minimum and does not announce a nonexistent recovery', async () => {
  const { controller } = replicas();
  await controller.reconcileServicesTick('org');
  expect(controller.drainAndStopReplica).not.toHaveBeenCalled();
  expect(controller.bus.emit).not.toHaveBeenCalled();
});

it('attempts to fill all missing slots and reports no recovery on failed placement', async () => {
  const { controller, svc } = replicas();
  svc.replicas.length = 0;
  await controller.reconcileServicesTick('org');
  expect(controller.launchLocalReplica).toHaveBeenCalledTimes(2);
  expect(controller.bus.emit).not.toHaveBeenCalled();
});

it('releases an accepted reservation after losing a replica start response', async () => {
  const { controller, svc } = replicas();
  const call = controller.peerClient.callTrustedPeer;
  call
    .mockResolvedValueOnce({
      data: { id: 'r', state: 'accepted', expiresAt: new Date(Date.now() + 600000).toISOString() },
    })
    .mockRejectedValueOnce(new Error('lost response'));
  await expect(controller.launchRemoteReplica('org', svc, {}, 'b-host', 'b', 1)).rejects.toThrow(
    'lost response',
  );
  expect(call).toHaveBeenLastCalledWith(
    expect.objectContaining({ path: '/api/v1/connect/peer/compute/reservations/r/release' }),
  );
});

it('does not mix health check latency into routed traffic latency', async () => {
  const { controller } = replicas();
  await controller.reconcileServicesTick('org');
  for (const [query] of controller.prisma.computeServiceReplica.updateMany.mock.calls) {
    expect(query.data).not.toHaveProperty('avgLatencyMs');
  }
});

it('counts draining instances against the hard replica limit until released', async () => {
  const { controller, svc } = replicas();
  svc.maxReplicas = 2;
  svc.replicas[1]!.state = 'draining';
  await controller.evaluateAndScale('org', 'svc', {});
  expect(controller.launchLocalReplica).not.toHaveBeenCalled();
});

it('uses measured local CPU delta relative to the quota, excluding idle samples', async () => {
  const { controller, svc } = replicas();
  Object.assign(svc, { cpuMillicores: 500, scaleOutCpuPct: 75, scaleOutCooldownSec: 1 });
  controller.evaluateAndScale = vi.fn(async () => ({}));
  let usage = 100000;
  controller.hostAgent.get = async () => ({ state: 'running', allocationId: 'la', cpuUsageUsec: usage });
  vi.useFakeTimers();
  try {
    await controller.reconcileServicesTick('org');
    vi.advanceTimersByTime(3000);
    await controller.reconcileServicesTick('org');
    expect(controller.evaluateAndScale).not.toHaveBeenCalled();
    usage += 1350000; // 450 millicores for three seconds
    vi.advanceTimersByTime(3000);
    await controller.reconcileServicesTick('org');
    expect(controller.evaluateAndScale).toHaveBeenCalledWith('org', 'svc', expect.objectContaining({ desiredRemoteReplicas: 2 }));
  } finally {
    vi.useRealTimers();
  }
});

it('does not treat a failed status request as proof that a healthy local replica has exited', async () => {
  const { controller } = replicas();
  controller.hostAgent.get = async () => { throw new Error('agent timeout'); };
  await controller.reconcileServicesTick('org');
  expect(controller.drainAndStopReplica).not.toHaveBeenCalled();
  expect(controller.prisma.computeServiceReplica.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ id: 'local' }), data: expect.objectContaining({ state: 'degraded' }),
  }));
});

it('renews the same remote allocation through 70 minutes of simulated controller ticks', async () => {
  const { controller, svc } = replicas();
  const remote = svc.replicas[1]!;
  const leases: number[] = [];
  controller.prisma.computeServiceReplica.updateMany.mockImplementation(({ data }: { data: { leaseExpiresAt?: Date } }) => {
    if (data.leaseExpiresAt) {
      Object.assign(remote, data);
      leases.push(data.leaseExpiresAt.getTime());
    }
    return { count: 1 };
  });
  vi.useFakeTimers();
  try {
    for (let i = 0; i <= 70; i++) {
      await controller.reconcileServicesTick('org');
      expect(leases.at(-1)).toBeGreaterThan(Date.now());
      vi.advanceTimersByTime(60000);
    }
    expect(leases).toHaveLength(9);
    expect(controller.drainAndStopReplica).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it('serializes the last replica slot across two controllers before either starts a container', async () => {
  const { controller, svc } = replicas();
  const other = replicas().controller;
  other.prisma = controller.prisma;
  const start = vi.fn(async ({ body }: { body: { reservationId: string } }) => ({
    data: { replicaId: body.reservationId, allocationId: 'allocation', healthy: true, endpointPort: 8081 },
  }));
  let sequence = 0;
  controller.peerClient = other.peerClient = {
    callTrustedPeer: async (req: { path: string; body: { reservationId: string } }) => {
      if (req.path.endsWith('/reservations')) return { data: {
        id: 'r' + ++sequence, state: 'accepted', expiresAt: new Date(Date.now() + 600000).toISOString(),
      } };
      if (req.path.endsWith('/release')) return { data: { id: req.path.split('/').at(-2), state: 'released' } };
      return start(req);
    },
  };
  await Promise.allSettled([controller, other].map((c) =>
    c.launchRemoteReplica('org', svc, {}, 'b-host', 'b', 1)));
  expect(start).toHaveBeenCalledTimes(1);
});

it('does not route to an expired replica even before the next health tick', async () => {
  const { ComputeServiceLoadBalancerService } = await import('../../src/modules/compute/services/service-load-balancer.service.js');
  const { controller, svc } = replicas();
  svc.replicas.length = 1;
  Object.assign(svc.replicas[0]!, { weight: 100, leaseExpiresAt: new Date(0) });
  controller.prisma.computeSchedulerConfig = { findUnique: async () => ({}) };
  controller.prisma.computeServiceReplica.updateMany.mockResolvedValue({ count: 1 });
  const lb = Object.assign(Object.create(ComputeServiceLoadBalancerService.prototype), {
    prisma: controller.prisma, identityService: controller.identityService, rrCounter: 0,
    localLoopbackRequest: vi.fn(async () => ({ statusCode: 200 })),
  });
  await expect(lb.routeHttpRequest('org', 'svc', { path: '/' })).rejects.toMatchObject({ status: 503 });
  expect(lb.localLoopbackRequest).not.toHaveBeenCalled();
});

it('returns a known response exactly once if recording routing metrics loses its acknowledgement', async () => {
  const { ComputeServiceLoadBalancerService } = await import('../../src/modules/compute/services/service-load-balancer.service.js');
  const { controller, svc } = replicas();
  for (const replica of svc.replicas) Object.assign(replica, {
    weight: 100, errorCount: 0, isLocal: true, endpointPort: 8080, leaseExpiresAt: new Date(Date.now() + 60000),
  });
  controller.prisma.computeSchedulerConfig = { findUnique: async () => ({}) };
  const updates = controller.prisma.computeServiceReplica;
  updates.updateMany.mockResolvedValue({ count: 1 });
  updates.update.mockResolvedValue({}).mockRejectedValueOnce(new Error('metrics acknowledgement lost'));
  const lb = Object.assign(Object.create(ComputeServiceLoadBalancerService.prototype), {
    prisma: controller.prisma, identityService: controller.identityService, rrCounter: 0,
    latency: { record: vi.fn() },
    localLoopbackRequest: vi.fn(async () => ({ statusCode: 200, body: 'accepted' })),
    syncRoutingTable: vi.fn().mockResolvedValue({}),
  });
  await expect(lb.routeHttpRequest('org', 'svc', { path: '/' })).resolves.toMatchObject({ body: 'accepted' });
  expect(lb.localLoopbackRequest).toHaveBeenCalledTimes(1);
  expect(lb.latency.record).toHaveBeenCalledTimes(1);
  expect(updates.update).toHaveBeenCalledTimes(1);
  expect(lb.syncRoutingTable).not.toHaveBeenCalled();
});

it('keeps a draining replica reserved while an in-flight request is unfinished', async () => {
  const { controller } = replicas();
  delete controller.drainAndStopReplica;
  const rep = { id: 'rep', isLocal: true, serviceId: 'svc', state: 'healthy', reservationId: 'r',
    activeConnections: 1, leaseExpiresAt: new Date(Date.now() + 60000) };
  Object.assign(controller.prisma.computeServiceReplica, { findFirst: async () => rep, findUnique: async () => rep });
  controller.releaseReservation = { executeInternal: vi.fn(async () => ({ id: 'r', state: 'released' })) };
  vi.useFakeTimers();
  try {
    const result = controller.drainAndStopReplica('org', 'rep', 'drain');
    const check = expect(result).rejects.toMatchObject({ response: { code: 'REPLICA_DRAIN_PENDING' } });
    await vi.advanceTimersByTimeAsync(3100);
    await check;
    expect(controller.releaseReservation.executeInternal).not.toHaveBeenCalled();
    rep.activeConnections = 0;
    await controller.drainAndStopReplica('org', 'rep', 'drain');
    expect(controller.releaseReservation.executeInternal).toHaveBeenCalledTimes(1);
  } finally { vi.useRealTimers(); }
});

it('refuses a peer service launch when its grant was revoked after reservation', async () => {
  const { controller } = replicas();
  const policy = { enabled: true, installationId: 'local', emergencyStopActive: false };
  const tx = {
    $executeRaw: vi.fn(),
    computeContributionPolicy: { findUniqueOrThrow: async () => policy },
    computePeerGrant: { findUnique: async () => ({ enabled: false, revokedAt: new Date() }) },
    computeReservation: { findUnique: async () => ({
      id: 'r', state: 'accepted', requestingInstallationId: 'peer', destinationInstallationId: 'local',
      expiresAt: new Date(Date.now() + 60000), workloadCategory: 'service_replica', runtime: 'docker',
      cpuMillicores: 200, memoryBytes: 104857600n,
    }), update: vi.fn() },
  };
  Object.assign(controller.prisma, tx, { $transaction: (fn: (db: unknown) => Promise<void>) => fn(tx) });
  await expect(controller.handlePeerStartReplica({
    identity: { organizationId: 'org', installationId: 'local' },
    peer: { id: 'peer-id', peerInstallationId: 'peer', inboundPermissions: ['compute:services:manage', 'compute:workloads:execute'] },
  }, { reservationId: 'r', cpuMillicores: 200, memoryBytes: 104857600 })).rejects.toMatchObject({ response: { code: 'PEER_GRANT_DENIED' } });
  expect(tx.computeReservation.update).not.toHaveBeenCalled();
});
