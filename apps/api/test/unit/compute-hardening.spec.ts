// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { sealPeerMessage } from '../../src/modules/connect/shared/connect-crypto.js';
import { ComputePeerController } from '../../src/modules/compute/compute-peer.controller.js';
import { RequestContextStore } from '../../src/core/context/request-context.js';
import { ReleaseComputeReservationCommand } from '../../src/modules/compute/reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from '../../src/modules/compute/reservations/commands/renew-reservation.command.js';
import { ComputePolicyService } from '../../src/modules/compute/shared/compute-policy.service.js';

const peer = {
  orgId: 'org',
  peerId: 'peer',
  requestingInstallationId: 'remote',
  enforcePeerGrant: true as const,
};

const verified = {
  ok: true,
  allocationId: 'allocation',
  terminated: true,
  remainingPids: 0,
  cgroupRemoved: true,
  workspaceRemoved: true,
  containerRemoved: true,
};

const emptyHost = {
  reachable: true,
  orphansFound: 0,
  orphansCleaned: 0,
  activeAllocationIds: [] as string[],
  managedCgroupAllocationIds: [] as string[],
  failedCleanups: [] as Array<{ allocationId: string; remainingPids: number; error?: string }>,
};

function fixture() {
  const now = new Date();
  const reservation = {
    id: 'reservation', organizationId: 'org', destinationInstallationId: 'local',
    requestingInstallationId: 'remote', workloadCategory: 'diagnostic', runtime: 'restricted_host',
    state: 'active', cpuMillicores: 200, memoryBytes: 64n, storageBytes: 16n,
    expiresAt: new Date(now.getTime() + 60_000), createdAt: now, updatedAt: now,
    releasedAt: null, revokedReason: null,
  };
  const allocation = {
    id: 'allocation', reservationId: reservation.id, installationId: 'local', organizationId: 'org',
    workloadCategory: reservation.workloadCategory, runtime: reservation.runtime,
    state: 'running', cleanupStatus: 'pending', cleanupDetail: null, cleanedUpAt: null,
    startedAt: now, endedAt: null,
  };
  const policy = {
    id: 'policy', organizationId: 'org', installationId: 'local', enabled: true,
    mode: 'dynamic', emergencyStopActive: false, allowedWorkloadCategories: ['diagnostic'],
    allowedRuntimes: ['restricted_host'], maxPids: 128,
  };
  const grant = {
    organizationId: 'org', peerId: 'peer', enabled: true, revokedAt: null as Date | null, expiresAt: null as Date | null,
    allowedWorkloadCategories: ['diagnostic'], allowedRuntimes: ['restricted_host'],
    maxCpuMillicores: null, maxMemoryBytes: null, maxStorageBytes: null,
  };
  const reservationRow = () => ({ ...reservation, allocation: { ...allocation } });
  const allocationRow = () => ({ ...allocation, reservation: { ...reservation } });
  const lockSql: string[] = [];
  let inTransaction = false;
  const lock = async (sql: TemplateStringsArray) => {
    expect(inTransaction).toBe(true);
    lockSql.push(sql.join('?'));
    return [{ id: reservation.id }];
  };
  const updateReservation = ({ data }: { data: object }) => {
    Object.assign(reservation, data);
    return reservationRow();
  };
  const updateAllocation = ({ data }: { data: object }) => {
    Object.assign(allocation, data);
    return allocationRow();
  };
  const tx = {
    $executeRaw: lock,
    $queryRaw: lock,
    connectIdentity: { findUnique: () => ({ installationId: 'local' }) },
    computePeerGrant: { findUnique: () => ({ ...grant }) },
    computeSchedulerConfig: { findUnique: async () => ({ resourceSharingEnabled: true }) },
    computeContributionPolicy: {
      findUnique: () => ({ ...policy }), findUniqueOrThrow: () => ({ ...policy }),
    },
    computeReservation: {
      findFirst: reservationRow, findUnique: reservationRow, findUniqueOrThrow: reservationRow,
      findMany: vi.fn(async () => [reservationRow()]),
      update: updateReservation, updateMany: (opts: { data: object }) => {
        updateReservation(opts);
        return { count: 1 };
      },
    },
    computeAllocation: {
      findUnique: allocationRow, findMany: async () => [allocationRow()],
      update: updateAllocation, updateMany: (opts: { data: object }) => {
        updateAllocation(opts);
        return { count: 1 };
      },
    },
  };
  const db = {
    ...tx,
    $transaction: async <T>(work: (client: typeof tx) => Promise<T>) => {
      expect(inTransaction).toBe(false);
      inTransaction = true;
      try {
        return await work(tx);
      } finally {
        inTransaction = false;
      }
    },
  };
  const host = { post: vi.fn(async (_path: string, _body?: object): Promise<unknown> => verified) };
  const bus = { emit: vi.fn() };
  const releaseCommand = new ReleaseComputeReservationCommand(db as never, host as never, bus as never);
  const renewCommand = new RenewComputeReservationCommand(db as never, host as never);
  const release = (options = peer) => releaseCommand.execute(reservation.id, options);
  const renew = (options = peer) => renewCommand.execute(reservation.id, { leaseSeconds: 120 }, options);
  const service = new ComputePolicyService(
    {} as never, db as never,
    { getHostIdentity: async () => ({ organizationId: 'org', installationId: 'local' }) } as never, host as never, bus as never,
  );
  vi.spyOn(service, 'refreshLocalSnapshot').mockResolvedValue({} as never);
  vi.spyOn(service, 'syncPolicyToHostAgent').mockResolvedValue({} as never);
  return {
    reservation, allocation, policy, grant, host, bus, tx, lockSql, release, renew, renewCommand, service,
    inTransaction: () => inTransaction,
  };
}

describe('reservation release proof', () => {
  it.each([
    ['missing proof', { ok: true }],
    ['host reported failure', { ...verified, ok: false }],
    ['another allocation', { ...verified, allocationId: 'other' }],
    ['execution active', { ...verified, terminated: false }],
    ['remaining PIDs', { ...verified, remainingPids: 1 }],
    ['cgroup present', { ...verified, cgroupRemoved: false }],
    ['workspace present', { ...verified, workspaceRemoved: false }],
    ['container present', { ...verified, containerRemoved: false }],
  ])('retains capacity after %s', async (_reason, proof) => {
    const f = fixture();
    f.host.post.mockResolvedValue(proof);
    await f.release();
    expect(f.reservation.state).toBe('reconciling');
    expect(f.reservation.releasedAt).toBeNull();
    expect(['partial', 'failed']).toContain(f.allocation.cleanupStatus);
    expect(f.allocation.cleanupDetail).toEqual(expect.any(String));
    expect(f.allocation.cleanedUpAt).toBeNull();
    expect(f.bus.emit).not.toHaveBeenCalled();
    const committed = await f.service.getCommittedResources('org', 'local');
    expect(committed.committedCpuMillicores).toBe(f.reservation.cpuMillicores);
  });

  it('commits reconciling before contacting an unreachable host, then retries and emits once', async () => {
    const f = fixture();
    f.host.post.mockImplementationOnce(async () => {
      expect(f.inTransaction()).toBe(false);
      expect(f.reservation.state).toBe('reconciling');
      throw new Error('host unavailable');
    });
    await f.release();
    expect(f.allocation.cleanupStatus).toBe('failed');
    expect(f.reservation.releasedAt).toBeNull();
    expect(f.bus.emit).not.toHaveBeenCalled();
    await f.release();
    expect(f.allocation).toMatchObject({ state: 'terminated', cleanupStatus: 'verified', cleanedUpAt: expect.any(Date) });
    expect(f.reservation).toMatchObject({ state: 'released', releasedAt: expect.any(Date) });
    await f.release();
    expect(f.bus.emit).toHaveBeenCalledTimes(1);
    expect(f.bus.emit).toHaveBeenCalledWith('compute.reservation_released', expect.objectContaining({ reservationId: 'reservation' }));
    expect(f.host.post).toHaveBeenCalledTimes(2);
  });
});

describe('reservation authorization and locking', () => {
  it.each(['release', 'renew'] as const)('passes the authenticated caller identity from the sealed %s route', async action => {
    const command = { execute: vi.fn(async () => ({ state: 'active' })) };
    const controller = new ComputePeerController({} as never, {} as never, command as never, command as never, {} as never);
    const secret = randomBytes(32).toString('base64url');
    const path = `/connect/peer/compute/reservations/reservation/${action}`;
    const ts = new Date().toISOString();
    const req = {
      originalUrl: path, header: () => ts,
      connectPeer: {
        peer: { id: 'peer', peerInstallationId: 'remote', inboundPermissions: ['compute:diagnostics:run'] },
        identity: { organizationId: 'org', installationId: 'local' }, peerSecret: secret, nonce: 'nonce',
      },
    };
    const input = { leaseSeconds: 120, requestingInstallationId: 'spoofed', orgId: 'other' };
    const sealed = sealPeerMessage(secret, 'nonce', `remote:local:${ts}:${path}`, JSON.stringify(input));
    await controller[action](req as never, 'reservation', { sealed });
    const expectedCaller = { ...peer, inboundPermissions: ['compute:diagnostics:run'] };
    const args = action === 'release' ? ['reservation', expectedCaller] : ['reservation', { leaseSeconds: 120 }, expectedCaller];
    expect(command.execute).toHaveBeenCalledWith(...args);
  });

  it.each(['release', 'renew'] as const)('denies %s to another installation before changing state', async (action) => {
    const f = fixture();
    await expect(f[action]({ ...peer, requestingInstallationId: 'other' })).rejects.toMatchObject({
      response: { code: 'RESERVATION_OWNERSHIP_DENIED' }, status: 403,
    });
    expect(f.reservation.state).toBe('active');
    expect(f.host.post).not.toHaveBeenCalled();
  });

  it.each(['release', 'renew'] as const)('revalidates the peer grant on %s', async (action) => {
    const f = fixture();
    f.grant.enabled = false;
    await expect(f[action]()).rejects.toMatchObject({ status: 403 });
    expect(f.host.post).not.toHaveBeenCalled();
  });

  it.each(['revokedAt', 'expiresAt'] as const)('rejects an enabled grant with a past %s timestamp', async field => {
    const f = fixture();
    f.grant[field] = new Date(Date.now() - 1000);
    await expect(f.renew()).rejects.toMatchObject({ status: 403 });
    await expect(f.release()).rejects.toMatchObject({ status: 403 });
    expect(f.host.post).not.toHaveBeenCalled();
  });

  it.each(['disabled', 'emergency'])('rejects renewal while contribution policy is %s', async (reason) => {
    const f = fixture();
    if (reason === 'disabled') f.policy.enabled = false;
    else f.policy.emergencyStopActive = true;
    const expiry = f.reservation.expiresAt;
    await expect(f.renew()).rejects.toThrow();
    expect(f.reservation.expiresAt).toEqual(expiry);
  });

  it('uses the local installation identity for internal requests', async () => {
    const f = fixture();
    await expect(RequestContextStore.run({ requestId: 'req', organizationId: 'org' }, () =>
      f.renewCommand.execute(f.reservation.id, { leaseSeconds: 120 }))).rejects.toMatchObject({
      response: { code: 'RESERVATION_OWNERSHIP_DENIED' }, status: 403,
    });
  });

  it('locks the policy and reservation before extending the lease and rejects renewal during release', async () => {
    const f = fixture();
    const expiry = f.reservation.expiresAt;
    await f.renew();
    expect(f.reservation.expiresAt.getTime()).toBeGreaterThan(expiry.getTime());
    for (const table of ['compute_contribution_policy', 'compute_reservation']) {
      expect(f.lockSql.some(sql => sql.includes(table) && /FOR UPDATE/i.test(sql))).toBe(true);
    }
    let attempted = false;
    f.host.post.mockImplementationOnce(async () => {
      await expect(f.renew()).rejects.toThrow();
      attempted = true;
      return verified;
    });
    await f.release();
    expect(attempted).toBe(true);
    expect(f.reservation.state).toBe('released');
  });
});

describe('reservation reconciliation', () => {
  it('leaves a live workload with an unexpired lease for the workload supervisor', async () => {
    const f = fixture();
    f.allocation.workloadCategory = 'batch';
    f.host.post.mockResolvedValue({ ...emptyHost, activeAllocationIds: [f.allocation.id] });
    await f.service.startupReconcile();
    expect(f.reservation.state).toBe('active');
    expect(f.host.post).not.toHaveBeenCalledWith('/v1/compute/workloads/terminate', expect.anything());
  });

  it('preserves stale allocations through an outage and recovers them on a periodic tick', async () => {
    const f = fixture();
    f.host.post.mockRejectedValue(new Error('host unavailable'));
    await f.service.startupReconcile();
    expect(f.reservation.state).toBe('reconciling');
    expect(f.allocation.state).toBe('reconciling');
    expect(f.allocation.cleanupStatus).not.toBe('verified');
    expect(f.allocation.cleanedUpAt).toBeNull();
    f.host.post.mockImplementation(async path => path === '/v1/compute/reconcile' ? emptyHost : verified);
    await f.service.periodicTick();
    expect(f.host.post).toHaveBeenCalledWith('/v1/compute/reconcile', { allocationIds: [f.allocation.id] });
    expect(['expired', 'released']).toContain(f.reservation.state);
    expect(f.allocation.cleanupStatus).toBe('verified');
    expect(f.allocation.cleanedUpAt).toBeInstanceOf(Date);
  });

  it('recovers an interrupted explicit release on a periodic tick and emits its release event', async () => {
    const f = fixture();
    f.host.post.mockRejectedValueOnce(new Error('agent restarting'));
    await f.release();
    f.host.post.mockResolvedValue(emptyHost);
    await f.service.periodicTick();
    expect(f.reservation.state).toBe('released');
    expect(f.bus.emit).toHaveBeenCalledTimes(1);
    expect(f.bus.emit).toHaveBeenCalledWith('compute.reservation_released', expect.objectContaining({ reservationId: 'reservation' }));
  });

  it.each([
    { activeAllocationIds: ['allocation'] },
    { managedCgroupAllocationIds: ['allocation'] },
    { failedCleanups: [{ allocationId: 'allocation', remainingPids: 3, error: 'busy' }] },
  ])('holds capacity while host reports residual state %o and termination is incomplete', async residual => {
    const f = fixture();
    f.host.post.mockImplementation(async path => path === '/v1/compute/reconcile'
      ? { ...emptyHost, ...residual } : { ...verified, remainingPids: 3 });
    await f.service.startupReconcile();
    expect(f.reservation.state).toBe('reconciling');
    expect(f.allocation.cleanupStatus).not.toBe('verified');
    expect(f.reservation.releasedAt).toBeNull();
  });

  it('requires a complete host inventory before declaring a stale allocation absent', async () => {
    const f = fixture();
    f.host.post.mockResolvedValue({ reachable: true, orphansFound: 0, orphansCleaned: 0 });
    await f.service.startupReconcile();
    expect(f.reservation.state).toBe('reconciling');
    expect(f.allocation.cleanupStatus).not.toBe('verified');
    expect(f.reservation.releasedAt).toBeNull();
  });

  it('calls the workload runtime when a stale general-purpose allocation is still present', async () => {
    const f = fixture();
    f.allocation.workloadCategory = 'batch';
    f.reservation.expiresAt = new Date(0);
    f.host.post.mockImplementation(async path => path === '/v1/compute/reconcile'
      ? { ...emptyHost, activeAllocationIds: [f.allocation.id] } : verified);
    await f.service.startupReconcile();
    expect(f.host.post).toHaveBeenCalledWith('/v1/compute/workloads/terminate', { allocationId: f.allocation.id });
    expect(f.allocation.cleanupStatus).toBe('verified');
    expect(f.reservation.releasedAt).toBeInstanceOf(Date);
  });

  it('ignores an overdue scan result when the lease was renewed before the row lock', async () => {
    const f = fixture();
    const oldLease = new Date(Date.now() - 10_000);
    f.tx.computeReservation.findMany.mockResolvedValue([{ ...f.reservation, allocation: f.allocation, expiresAt: oldLease }]);
    f.host.post.mockResolvedValue(emptyHost);
    await f.service.periodicTick();
    expect(f.reservation.state).toBe('active');
    expect(f.allocation.state).toBe('running');
    expect(f.reservation.releasedAt).toBeNull();
  });
});

it('blocks peer renewal after the master switch is disabled', async () => {
  const f = fixture();
  const expires = f.reservation.expiresAt;
  Object.assign(f.tx, { computeSchedulerConfig: { findUnique: async () => ({ resourceSharingEnabled: false }) } });
  await expect(f.renew()).rejects.toMatchObject({ status: 409 });
  expect(f.reservation.expiresAt).toEqual(expires);
  expect(f.host.post).not.toHaveBeenCalled();
});
