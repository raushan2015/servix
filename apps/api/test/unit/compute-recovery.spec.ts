// Author: RAUSHAN KUMAR CHAUDHARY
import { ComputeWorkloadMigrationService } from '../../src/modules/compute/migration/workload-migration.service.js';
import { expect, it, vi } from 'vitest';
import { ComputeWorkloadOrchestratorService } from '../../src/modules/compute/workloads/workload-orchestrator.service.js';
import { ComputeLogicalWorkloadService } from '../../src/modules/compute/planner/logical-workload.service.js';
import { DatasetProcessingAdapter } from '../../src/modules/compute/adapters/dataset-processing.adapter.js';
import { digestJson } from '../../src/modules/compute/adapters/integrity.js';

it.each(['collection', 'missing output', 'cleanup'])(
  'fails detached execution with unverified %s',
  async (fault) => {
    const supervisor = Object.assign(Object.create(ComputeWorkloadOrchestratorService.prototype), {
      inFlightExecutions: new Set(),
      detachedAttempts: new Map(),
      identityService: { ensureIdentity: async () => ({ installationId: 'local' }) },
      hostAgent: {
        get: async () => ({ allocationId: 'al', state: 'exited', exitCode: 0, logs: '' }),
        post: async () => {
          if (fault === 'collection') throw new Error('lost output');
          return { files: [] };
        },
      },
      releaseReservation: {
        executeInternal: async () => {
          if (fault === 'cleanup') throw new Error('lost cleanup');
          return { allocation: { cleanupStatus: 'verified' } };
        },
      },
      prisma: { computeExecutionAttempt: { updateMany: async () => ({ count: 1 }) } },
      finalizeSuccess: vi.fn(),
      markFinalWorkloadState: vi.fn(),
    });
    await supervisor.reconcileDetachedLocalAttempt(
      'org',
      {
        id: 'w',
        outputDeclarations:
          fault === 'missing output' ? [{ relativePath: 'required', required: true }] : [],
      },
      { id: 'a', reservationId: 'r', allocationId: 'al' },
    );
    expect(supervisor.finalizeSuccess).not.toHaveBeenCalled();
    expect(supervisor.markFinalWorkloadState).toHaveBeenCalledWith(
      'org',
      'w',
      'a',
      'failed',
      expect.any(String),
      expect.anything(),
    );
  },
);

it.each(['digest', 'stale attempt'])(
  'records terminal aggregation failure on %s mismatch',
  async (fault) => {
    const partialOutput = { start: 0, end: 2, count: 2, sum: 3, min: 1, max: 2 };
    const plan = {
      id: 'plan',
      createdAt: new Date(),
      state: 'running',
      logicalSpec: {
        adapterId: 'dataset_processing',
        category: 'data_processing',
        operation: 'sum',
        input: {
          format: 'ndjson',
          schema: [{ name: 'x', type: 'number' }],
          data: '{"x":1}\n{"x":2}',
          field: 'x',
          recordCount: 2,
        },
        expectedChecksumSha256: fault === 'digest' ? '0'.repeat(64) : undefined,
      },
      partitions: [
        {
          id: 'p',
          partitionId: 'part',
          claimVersion: 1,
          childWorkloadId: 'child',
          state: 'completed',
          producingAttemptId: fault === 'digest' ? 'a' : 'stale',
          producingClaimVersion: 1,
          partialOutput,
          partialChecksumSha256: digestJson(partialOutput),
        },
      ],
    };
    const update = vi.fn(async ({ data }) => {
      Object.assign(plan, data);
      return { count: 1 };
    });
    const prisma = {
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
      $executeRaw: async () => 1,
      computeWorkloadPlan: { findUnique: async () => plan, update, updateMany: update },
      computeWorkload: {
        findMany: async () => [
          {
            id: 'child',
            state: 'completed',
            activeAttemptId: 'a',
            attempts: [{ id: 'a', fenced: false, state: 'completed' }],
          },
        ],
      },
      computeTaskGraphStage: { updateMany: vi.fn() },
      computeAggregationAttempt: { create: vi.fn() },
    };
    const controller = Object.assign(Object.create(ComputeLogicalWorkloadService.prototype), {
      aggregatingPlans: new Set(),
      prisma,
      registry: { resolveForWorkload: () => new DatasetProcessingAdapter() },
      bus: { emit: vi.fn() },
    });
    await controller.reconcilePlanIfReady('org', 'plan');
    expect(plan.state).toBe('failed');
    await controller.reconcilePlanIfReady('org', 'plan');
    expect(controller.bus.emit).toHaveBeenCalledTimes(1);
  },
);

function makeSupervisor(state: string) {
  const workload = {
    id: 'w',
    organizationId: 'org',
    state,
    activeAttemptId: 'a',
    batchId: null,
    claimVersion: 2,
    capabilities: [],
    _count: { dependents: 0 },
  };
  const prisma = {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
    $executeRaw: async () => 1,
    computeWorkload: {
      findUnique: async () => workload,
      update: vi.fn(async ({ data }) => Object.assign(workload, data)),
    },
    computeExecutionAttempt: {
      findUnique: async () => ({ id: 'a', state: 'collecting_results', fenced: false }),
      update: vi.fn().mockResolvedValue({}),
    },
    computeWorkloadEvent: { create: vi.fn() },
  };
  const supervisor = Object.assign(Object.create(ComputeWorkloadOrchestratorService.prototype), {
    prisma,
    bus: { emit: vi.fn() },
    log: { warn: vi.fn() },
    refreshBatchSummary: vi.fn(),
  });
  return { supervisor, workload, prisma };
}

it('settles cancellation during collection without accepting output or claiming execution was stopped', async () => {
  const { supervisor, workload, prisma } = makeSupervisor('cancel_requested');
  await supervisor.finalizeSuccess('org', 'w', 'a', {
    exitCode: 0,
    cleanupStatus: 'verified',
    logs: '',
    outputFiles: [],
    actorInstallationId: 'local',
  });
  expect(workload.state).toBe('cancelled');
  expect(prisma.computeExecutionAttempt.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ fenced: true, exitCode: 0, cleanupStatus: 'verified' }),
    }),
  );
  expect(supervisor.bus.emit).not.toHaveBeenCalledWith(
    'compute.workload_completed',
    expect.anything(),
  );
});

it('ignores an interruption from a superseded attempt', async () => {
  const { supervisor, workload, prisma } = makeSupervisor('running');
  await supervisor.handleAttemptInterruption('org', workload, 'late', { attemptId: 'stale' });
  expect(prisma.computeWorkload.update).not.toHaveBeenCalled();
  expect(prisma.computeExecutionAttempt.update).not.toHaveBeenCalled();
});

it.each([0, 1])(
  'renews a detached local lease only for locally owned work at hop %i',
  async (hopCount) => {
    const { supervisor, workload } = makeSupervisor('running');
    Object.assign(supervisor, {
      inFlightExecutions: new Set(),
      detachedAttempts: new Map(),
      identityService: { ensureIdentity: async () => ({ installationId: 'local' }) },
      hostAgent: { get: async () => ({ allocationId: 'al', state: 'running' }) },
      renewReservation: { executeInternal: vi.fn() },
    });
    await supervisor.reconcileDetachedLocalAttempt(
      'org',
      { ...workload, hopCount },
      { id: 'a', allocationId: 'al', reservationId: 'r' },
    );
    expect(supervisor.renewReservation.executeInternal).toHaveBeenCalledTimes(hopCount ? 0 : 1);
  },
);

it('advances past a full deferred queue page and shares one capacity snapshot per pass', async () => {
  const rows = ['a', 'b', 'c'].map((id) => ({
    id,
    state: 'queued',
    createdAt: new Date(),
    updatedAt: new Date(),
    dependencies: [],
  }));
  const seen: string[] = [];
  const placementSnapshot = vi.fn(async () => ({}));
  const supervisor = Object.assign(Object.create(ComputeWorkloadOrchestratorService.prototype), {
    queueSkip: 0,
    peerBackoffUntil: new Map(),
    recordDeferral: vi.fn(),
    resolveRemoteUnknownWorkloads: vi.fn().mockResolvedValue(0),
    identityService: { ensureIdentity: async () => ({ installationId: 'local' }) },
    scheduler: {
      evaluateOverload: async () => ({}),
      ensureConfig: async () => ({}),
      placementSnapshot,
      selectDestination: async ({ workload }: { workload: { id: string } }) => {
        seen.push(workload.id);
        return { selected: null };
      },
    },
    prisma: {
      computeCapacitySnapshot: { count: async () => 0 },
      computeWorkload: {
        findMany: async ({ skip, take }: { skip?: number; take?: number }) =>
          skip == null || take == null ? [] : rows.slice(skip, skip + take),
      },
    },
  });
  for (let i = 0; i < 3; i++) await supervisor.rebalance('org', { maxDispatch: 2 });
  expect(seen).toEqual(['a', 'b', 'c', 'a', 'b']);
  expect(supervisor.recordDeferral).toHaveBeenCalledTimes(seen.length);
  expect(placementSnapshot).toHaveBeenCalledTimes(3);
});

it.each([true, false])('records the chosen placement inside the winning claim transaction (local=%s)', async (isLocal) => {
  const job = { id: 'job', state: 'queued', claimVersion: 1, createdAt: new Date(), updatedAt: new Date(), dependencies: [] };
  const selected = { isLocal, installationId: isLocal ? 'local' : 'remote', peerId: isLocal ? null : 'peer' };
  const decisionData = { workloadId: job.id, selectedInstallationId: selected.installationId };
  const cfg = { resourceSharingEnabled: true, mode: 'automatic_assistance', configRevision: 1 };
  const tx = {
    $executeRaw: vi.fn(),
    computeSchedulerConfig: { findUnique: async () => cfg },
    computeWorkload: { findUnique: async () => job, update: vi.fn() },
    computeSchedulingDecision: { create: vi.fn() },
  };
  const supervisor = Object.assign(Object.create(ComputeWorkloadOrchestratorService.prototype), {
    peerBackoffUntil: new Map(),
    localCapacityRetryAt: 0,
    identityService: { ensureIdentity: async () => ({ installationId: 'local' }) },
    scheduler: {
      evaluateOverload: async () => ({}),
      ensureConfig: async () => cfg,
      placementSnapshot: async () => ({}),
      selectDestination: async () => ({ selected, decisionData }),
    },
    prisma: {
      $transaction: (claim: (client: typeof tx) => Promise<boolean>) => claim(tx),
      computeCapacitySnapshot: { count: async () => 0 },
      computeWorkload: { findMany: async ({ take }: { take?: number }) => take ? [job] : [] },
    },
    executeLocalAttempt: vi.fn().mockResolvedValue(undefined),
    executeRemoteAttempt: vi.fn().mockResolvedValue(undefined),
  });
  await supervisor.rebalance('org', { targetWorkloadId: job.id });
  expect(tx.computeWorkload.update).toHaveBeenCalledTimes(1);
  expect(tx.computeSchedulingDecision.create).toHaveBeenCalledExactlyOnceWith({ data: decisionData });
  expect(isLocal ? supervisor.executeLocalAttempt : supervisor.executeRemoteAttempt).toHaveBeenCalledTimes(1);
});

it('does not acknowledge migration state transfer from only an ID and strategy', async () => {
  const migration = Object.assign(Object.create(ComputeWorkloadMigrationService.prototype), {
    scheduler: {
      ensureConfig: async () => ({ resourceSharingEnabled: true, migrationEnabled: true }),
    },
  });
  const ctx = {
    identity: { organizationId: 'org' },
    peer: { inboundPermissions: ['compute:workloads:execute'] },
  };
  await expect(
    migration.handlePeerMigrationReceive(ctx, {
      migrationId: 'm',
      strategy: 'checkpoint_relocation',
    }),
  ).resolves.toMatchObject({ accepted: false, migrationId: 'm' });
});

it.each(['MAX_WORKLOADS_REACHED', 'LOCAL_CAPACITY_BUSY'])('defers %s before reservation without spending an execution retry', async reason => {
  const { conflict } = await import('../../src/core/errors/problem.js');
  const { supervisor, workload, prisma } = makeSupervisor('preparing');
  Object.assign(workload, { activeAttemptId: null, hopCount: 0, retryCount: 0, maxRetries: 0 });
  const updateMany = vi.fn(async ({ data }) => {
    Object.assign(workload, data);
    return { count: 1 };
  });
  Object.assign(prisma.computeWorkload, { updateMany });
  Object.assign(prisma, {
    computeCapacitySnapshot: {
      findUnique: async () => ({ expiresAt: new Date(Date.now() + 10000) }),
    },
  });
  Object.assign(supervisor, {
    identityService: { ensureIdentity: async () => ({ installationId: 'local' }) },
    inFlightExecutions: new Set(),
    peerBackoffUntil: new Map(),
    policyService: { ensureLocalPolicy: async () => ({ emergencyStopActive: false }) },
    createReservation: {
      execute: async () => {
        throw conflict('RESERVATION_REJECTED', reason);
      },
    },
  });
  await supervisor.executeLocalAttempt('org', 'w');
  expect(workload).toMatchObject({ state: 'queued', retryCount: 0 });
  expect(updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        id: 'w',
        claimVersion: 2,
        state: 'preparing',
        activeAttemptId: null,
      }),
    }),
  );
});

it('rejects a delayed cancellation for an earlier remote attempt under the workload lock', async () => {
  const { supervisor, prisma, workload } = makeSupervisor('running');
  Object.assign(workload, { remoteOriginPeerInstallationId: 'origin', remoteAttemptId: 'new', remoteReservationId: 'r' });
  supervisor.identityService = { ensureIdentity: async () => ({}) };
  await expect(supervisor.cancelWorkload('org', 'w', {
    peerOriginInstallationId: 'origin', peerAttemptId: 'old', peerReservationId: 'r',
  })).rejects.toMatchObject({ status: 409 });
  expect(prisma.computeWorkload.update).not.toHaveBeenCalled();
});

it('never launches a stale inbound request against a replacement claim', async () => {
  const { supervisor, workload } = makeSupervisor('preparing');
  Object.assign(workload, { activeAttemptId: null, remoteAttemptId: 'new', remoteReservationId: 'new-res', hopCount: 1 });
  Object.assign(supervisor, {
    identityService: { ensureIdentity: async () => ({}) }, inFlightExecutions: new Set(),
    releaseReservation: { executeInternal: vi.fn(async () => ({})) },
    policyService: { ensureLocalPolicy: vi.fn(async () => ({})) },
  });
  await supervisor.executeLocalAttempt('org', 'w', { peerAttemptId: 'old', existingReservationId: 'old-res' });
  expect(workload.state).toBe('preparing');
  expect(supervisor.policyService.ensureLocalPolicy).not.toHaveBeenCalled();
});

it('does not overlap a retry with an unconfirmed cleanup after an agent timeout', async () => {
  const { supervisor, workload } = makeSupervisor('running');
  Object.assign(workload, {
    hopCount: 0, capabilities: ['restartable'], sideEffects: 'none', maxRetries: 2, retryCount: 0,
    duplicateExecutionTolerant: false,
  });
  supervisor.rebalance = vi.fn(async () => ({}));
  await supervisor.handleAttemptInterruption('org', workload, 'agent timeout', { attemptId: 'a', cleanupStatus: 'partial' });
  expect(workload.state).toBe('failed');
  expect(supervisor.rebalance).not.toHaveBeenCalled();
});

it('settles a confirmed preemption after a lost reply without retrying an unsafe workload', async () => {
  const { supervisor, workload, prisma } = makeSupervisor('outcome_unknown');
  Object.assign(workload, { hopCount: 0, attempts: [{ id: 'a', peerId: 'peer', reservationId: 'r' }] });
  Object.assign(prisma.computeWorkload, { findMany: async () => [workload] });
  Object.assign(prisma, { connectPeer: { findUnique: async () => ({ trustStatus: 'trusted', peerInstallationId: 'host' }) } });
  Object.assign(supervisor, {
    identityService: { ensureIdentity: async () => ({}) }, inFlightExecutions: new Set(),
    peerClient: { callTrustedPeer: async () => ({ data: {
      workloadId: 'w', originAttemptId: 'a', reservationId: 'r', executionInstallationId: 'host',
      state: 'preempted', cleanupStatus: 'verified',
    } }) },
  });
  await supervisor.resolveRemoteUnknownWorkloads('org');
  expect(workload.state).toBe('preempted');
});

it.each(['source', 'destination', 'policy', 'cancel', 'none'])('commits relocation under lock only while both attempts remain current (%s)', async (race) => {
  const update = vi.fn();
  const cancel = vi.fn();
  const tx = {
    $executeRaw: vi.fn(async () => 1),
    computeSchedulerConfig: { findUnique: async () => race === 'policy' ? null : { configRevision: 3 } },
    computeWorkload: {
      findFirst: async ({ where }: { where: { id: string } }) => where.id === race ? null : { id: where.id },
      update: cancel,
    },
    computeMigration: { update: race === 'cancel' ? async () => { throw new Error('cancelled'); } : update },
  };
  const migration = Object.assign(Object.create(ComputeWorkloadMigrationService.prototype), {
    prisma: { $transaction: async (fn: (db: unknown) => Promise<void>) => fn(tx) },
  });
  const run = () => migration.switchWorkload({
    orgId: 'org', migrationId: 'migration', sourceId: 'source', sourceAttemptId: 'a',
    destinationId: 'destination', destinationAttemptId: 'b', reservationId: 'r',
    installationId: 'peer', revision: 3, bytes: 27, stopSource: true,
  });
  if (race === 'none') {
    await run();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ state: 'verifying_destination' }) }));
    expect(cancel).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'source', activeAttemptId: 'a', state: 'running' }),
      data: { state: 'cancel_requested' },
    }));
  } else {
    await expect(run()).rejects.toThrow();
    expect(cancel).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  }
});

it('restores collected bytes after release commits and the API loses its response', async () => {
  const { supervisor, workload, prisma } = makeSupervisor('collecting_results');
  const files = [{ relativePath: 'result', sizeBytes: 2, dataBase64: 'b2s=',
    sha256: '2689367b205c16ce32ed4200942b8b8b1e262dfc70d9bc9fbc77c49699a4f1df' }];
  const attempt = { id: 'a', allocationId: 'alloc', reservationId: 'r', workload, state: 'collecting_results',
    executionInstallationId: 'local', fenced: false, outputManifest: { pending: files }, logs: '', exitCode: 0 };
  Object.assign(workload, { hopCount: 0, storageBytes: 2048n, outputDeclarations: [{ relativePath: 'result', required: true }] });
  Object.assign(prisma.computeWorkload, { updateMany: vi.fn(), findMany: async () => [] });
  Object.assign(prisma.computeExecutionAttempt, { findMany: async () => [attempt] });
  Object.assign(prisma, {
    computeReservation: { findUnique: async () => ({ id: 'r', state: 'released',
      allocation: { id: 'alloc', state: 'terminated', cleanupStatus: 'verified' } }) },
    computeArtifact: { createMany: vi.fn() },
  });
  Object.assign(supervisor, {
    identityService: { getHostIdentity: async () => ({ organizationId: 'org', installationId: 'local' }) },
    inFlightExecutions: new Set(), detachedAttempts: new Map(), hostAgent: { post: vi.fn() },
  });
  await supervisor.reconcileWorkloadsOnStartup();
  expect(workload.state).toBe('completed');
  expect(prisma.computeArtifact.createMany).toHaveBeenCalledWith({
    data: [expect.objectContaining({ storageRef: 'inline:b2s=' })],
  });
  expect(supervisor.hostAgent.post).not.toHaveBeenCalled();
});

it('retries a lost status reply on restart without releasing the running allocation', async () => {
  const { supervisor, workload } = makeSupervisor('running');
  const get = vi.fn().mockRejectedValueOnce(new Error('agent timed out')).mockResolvedValue({ allocationId: 'al', state: 'running' });
  Object.assign(supervisor, {
    inFlightExecutions: new Set(), detachedAttempts: new Map(),
    identityService: { ensureIdentity: async () => ({ installationId: 'local' }) },
    hostAgent: { get }, renewReservation: { executeInternal: vi.fn() }, releaseReservation: { executeInternal: vi.fn().mockResolvedValue(null) },
  });
  await supervisor.reconcileDetachedLocalAttempt('org', { ...workload, hopCount: 0 }, { id: 'a', allocationId: 'al', reservationId: 'r' });
  expect(get).toHaveBeenCalledTimes(2);
  expect(supervisor.releaseReservation.executeInternal).not.toHaveBeenCalled();
  expect(supervisor.renewReservation.executeInternal).toHaveBeenCalledTimes(1);
  expect(workload.state).toBe('running');
});

it.each(['al', 'other'])('requires matching cleanup after a lost release response for %s', async id => {
  const { supervisor, workload, prisma } = makeSupervisor('collecting_results');
  const save = vi.fn().mockResolvedValue({ count: 1 });
  Object.assign(prisma.computeExecutionAttempt, { updateMany: save });
  const release = vi.fn().mockRejectedValueOnce(new Error('response lost')).mockResolvedValue({
    id: 'r', allocation: { id, state: 'terminated', cleanupStatus: 'verified' },
  });
  Object.assign(supervisor, { releaseReservation: { executeInternal: release }, finalizeSuccess: vi.fn(), markFinalWorkloadState: vi.fn() });
  await supervisor.storeLocalResults('org', workload, 'a', 'r', 'al', [], '', 'local');
  expect(save.mock.invocationCallOrder[0]).toBeLessThan(release.mock.invocationCallOrder[0]!);
  expect(release).toHaveBeenCalledTimes(2);
  expect(supervisor.finalizeSuccess).toHaveBeenCalledTimes(id === 'al' ? 1 : 0);
  expect(supervisor.markFinalWorkloadState).toHaveBeenCalledTimes(id === 'al' ? 0 : 1);
});

it.each(['expired', 'destination', 'minimum', 'policy', 'cancel', 'none'])('switches only to the confirmed leased service replica (%s)', async race => {
  const drain = vi.fn();
  const common = { state: 'healthy', healthStatus: 'healthy', weight: 100, leaseExpiresAt: new Date(Date.now() + 30000) };
  const tx = {
    $executeRaw: vi.fn(),
    computeSchedulerConfig: { findUnique: async () => race === 'policy' ? null : { configRevision: 3 } },
    computeRegisteredService: { findFirst: async () => ({
      enabled: true, minReplicas: race === 'minimum' ? 2 : 1, allowedDestinations: [],
      replicas: [
        { ...common, id: 'source', isLocal: true, allocationId: 'old' },
        { ...common, id: 'dest', isLocal: false, installationId: 'host', reservationId: race === 'destination' ? 'other' : 'r',
          allocationId: 'new', leaseExpiresAt: race === 'expired' ? new Date(0) : common.leaseExpiresAt },
      ],
    }) },
    computeMigration: { update: async () => { if (race === 'cancel') throw new Error('cancelled'); } },
    computeServiceReplica: { update: drain },
  };
  const migration = Object.assign(Object.create(ComputeWorkloadMigrationService.prototype), {
    prisma: { $transaction: async (fn: (db: unknown) => Promise<void>) => fn(tx) },
  });
  const run = () => migration.switchService({
    orgId: 'org', migrationId: 'migration', serviceId: 'svc', sourceId: 'source', sourceAllocationId: 'old',
    destinationId: 'dest', destinationAllocationId: 'new', reservationId: 'r', installationId: 'host', revision: 3, stopSource: true,
  });
  if (race === 'none') {
    await run();
    expect(drain).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'source', allocationId: 'old' }), data: { state: 'draining', weight: 0 },
    }));
  } else {
    await expect(run()).rejects.toThrow();
    expect(drain).not.toHaveBeenCalled();
  }
});

it('does not read all child outputs or trigger another placement pass while waiting', async () => {
  const findFirst = vi.fn()
    .mockResolvedValueOnce({ state: 'running', partitions: [] })
    .mockResolvedValueOnce({ state: 'completed' });
  const rebalance = vi.fn(async () => undefined);
  const controller = Object.assign(Object.create(ComputeLogicalWorkloadService.prototype), {
    prisma: { computeWorkloadPlan: { findFirst } },
    getPlan: async () => ({ state: 'completed' }),
    reconcilePlanIfReady: vi.fn(async () => undefined),
    orchestrator: { rebalance },
  });
  await controller.waitForPlanCompletion('org', 'plan', 5000);
  expect(findFirst).toHaveBeenCalledWith({
    where: { id: 'plan', organizationId: 'org' }, select: { state: true },
  });
  expect(rebalance).not.toHaveBeenCalled();
  expect(controller.reconcilePlanIfReady).not.toHaveBeenCalled();
});

it('restores a lost origin artifact from the trusted producer before serving it', async () => {
  const { ComputeArtifactTransferService } = await import('../../src/modules/compute/workloads/artifact-transfer.service.js');
  const sha256 = 'a'.repeat(64);
  const artifact = { sha256, storageRef: 'origin-cas:' + sha256, relativePath: 'result', sizeBytes: 80n,
    workload: { executionInstallationId: 'remote' } };
  const retain = vi.fn(async () => undefined);
  const download = vi.fn();
  const service = Object.assign(Object.create(ComputeArtifactTransferService.prototype), {
    prisma: {
      computeArtifact: { findFirst: async () => artifact },
      connectIdentity: { findUnique: async () => ({ installationId: 'local' }) },
      connectPeer: { findFirst: async () => ({ id: 'peer' }) },
    },
    hostAgent: { get: async () => ({ cached: false }), download },
    retainPeerOutput: retain,
  });
  await service.downloadArtifactToClient('org', 'workload', sha256, { setHeader: vi.fn() });
  expect(retain).toHaveBeenCalledWith('org', 'peer', sha256, 80);
  expect(download).toHaveBeenCalledTimes(1);
  retain.mockRejectedValueOnce(new Error('Peer copy unavailable'));
  await expect(service.downloadArtifactToClient('org', 'workload', sha256, { setHeader: vi.fn() })).rejects.toThrow();
  expect(download).toHaveBeenCalledTimes(1);
});

it.each([
  ['verifying_destination', true, true],
  ['transferring', false, false],
  ['switching', true, false],
  ['cleanup_source', true, false],
] as const)('fences orphaned %s before reclaiming only an unswitched replacement', async (state, owns, reclaim) => {
  const row = { id: 'migration', organizationId: 'org', state, updatedAt: new Date(0), newWorkloadId: 'replacement' };
  const claim = vi.fn(async () => ({ count: Number(owns) }));
  const cleanup = vi.fn(async () => false);
  const service = Object.assign(Object.create(ComputeWorkloadMigrationService.prototype), {
    prisma: { computeMigration: { findMany: async () => [row], updateMany: claim } },
    cleanupReplacement: cleanup,
  });
  await service.reconcileInterrupted('org');
  expect(claim).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: row.id, organizationId: 'org', state, updatedAt: row.updatedAt },
    data: expect.objectContaining({ state: ['transferring', 'verifying_destination'].includes(state) ? 'rollback_pending' : 'failed' }),
  }));
  expect(cleanup).toHaveBeenCalledTimes(Number(reclaim));
  expect(claim).toHaveBeenCalledTimes(1);
});

it('does not label an outstanding destination cancellation a successful rollback', async () => {
  const cancelWorkload = vi.fn(async () => ({ state: 'cancel_requested' }));
  const service = Object.assign(Object.create(ComputeWorkloadMigrationService.prototype), {
    orchestrator: { cancelWorkload },
  });
  const confirmed = await service.cleanupReplacement('org', { newWorkloadId: 'replacement', targetKind: 'workload' });
  expect(confirmed).toBe(false);
  expect(cancelWorkload).toHaveBeenCalledWith('org', 'replacement');
});

it('polling a queued child never manufactures partition failures or claim changes', async () => {
  const update = vi.fn(async () => undefined);
  const controller = Object.assign(Object.create(ComputeLogicalWorkloadService.prototype), {
    prisma: {
      computeWorkload: { findFirst: async () => ({
        id: 'w', state: 'queued', parentPlanId: 'plan', partitionId: 'p0',
      }) },
      computeWorkloadPartition: {
        findUnique: async () => ({ id: 'row', childWorkloadId: 'w', state: 'dispatched' }), update,
      },
    },
  });
  await controller.onChildWorkloadUpdate('org', 'w');
  await controller.onChildWorkloadUpdate('org', 'w');
  expect(update).not.toHaveBeenCalled();
});

it('fences the prior partition exactly when a failed child actually requeues', async () => {
  const { supervisor, workload, prisma } = makeSupervisor('running');
  const updateMany = vi.fn(async () => ({ count: 1 }));
  Object.assign(prisma, { computeWorkloadPartition: { updateMany } });
  Object.assign(workload, { parentPlanId: 'plan', partitionId: 'p0', retryCount: 0, maxRetries: 1, hopCount: 0 });
  supervisor.rebalance = vi.fn(async () => undefined);
  await supervisor.markFinalWorkloadState('org', 'w', 'a', 'failed', 'lost', { allowRetry: true });
  expect(updateMany).toHaveBeenCalledExactlyOnceWith({
    where: { organizationId: 'org', planId: 'plan', partitionId: 'p0', childWorkloadId: 'w', state: 'dispatched' },
    data: { claimVersion: { increment: 1 }, failureCount: { increment: 1 } },
  });
});

it('cancels a child published after the initial plan read but before cancellation acquires the plan', async () => {
  const emit = vi.fn();
  const plan = { id: 'plan', state: 'running', reason: 'test' };
  let locked = false;
  let committed = false;
  const prisma = {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const result = await fn(prisma);
      committed = true;
      return result;
    },
    $queryRaw: async (sql: TemplateStringsArray, ...values: unknown[]) => {
      expect(committed).toBe(false);
      expect(sql.join(' ')).toContain('UPDATE compute_workload');
      expect(values).toEqual(expect.arrayContaining(['org', 'plan']));
      return locked ? [{ id: 'child' }] : [];
    },
    computeWorkloadPlan: {
      findFirst: async () => plan,
      updateMany: async () => { locked = true; return { count: 1 }; },
    },
    computeWorkloadPartition: { updateMany: vi.fn() },
    computeTaskGraphStage: { updateMany: vi.fn() },
  };
  const planner = Object.assign(Object.create(ComputeLogicalWorkloadService.prototype), {
    prisma, bus: { emit }, getPlan: vi.fn(),
  });
  await planner.cancelPlan('org', 'plan');
  expect(emit).toHaveBeenCalledWith('compute.workload_cancelled', expect.objectContaining({ workloadId: 'child' }));
});

it('does not overwrite a terminal plan or partition on a late failure notification', async () => {
  const staleWrite = vi.fn();
  const prisma = {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
    computeWorkloadPlan: { findUnique: async () => ({ state: 'cancelled' }), updateMany: async () => ({ count: 0 }) },
    computeWorkloadPartition: { update: staleWrite, updateMany: staleWrite },
    computeTaskGraphStage: { updateMany: staleWrite },
  };
  const planner = Object.assign(Object.create(ComputeLogicalWorkloadService.prototype), { prisma });
  await planner.failPlanFromPartition('org', 'plan', 'row', 'p0', 'late');
  expect(staleWrite).not.toHaveBeenCalled();
});

it('settles the parent after a child is preempted with no retries left', async () => {
  const failPlanFromPartition = vi.fn();
  const planner = Object.assign(Object.create(ComputeLogicalWorkloadService.prototype), {
    failPlanFromPartition, prisma: {
      computeWorkload: { findFirst: async () => ({ id: 'w', parentPlanId: 'plan', partitionId: 'p0', state: 'preempted' }) },
      computeWorkloadPartition: { findUnique: async () => ({ id: 'row', childWorkloadId: 'w', state: 'dispatched' }) },
    },
  });
  await planner.onChildWorkloadUpdate('org', 'w');
  expect(failPlanFromPartition).toHaveBeenCalledOnce();
});

it.each([['rollback_pending', 'rolled_back'], ['cancel_pending', 'cancelled']])(
  'resumes %s after restart and waits for verified cleanup before reporting %s', async (state, terminal) => {
    const row = { id: 'migration', organizationId: 'org', state, updatedAt: new Date(0), newWorkloadId: 'replacement' };
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const cleanup = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const emit = vi.fn();
    const service = Object.assign(Object.create(ComputeWorkloadMigrationService.prototype), {
      prisma: { computeMigration: { findMany: async () => [row], updateMany } },
      cleanupReplacement: cleanup, bus: { emit },
    });
    await service.reconcileInterrupted('org');
    expect(emit).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledTimes(1);
    await service.reconcileInterrupted('org');
    expect(cleanup).toHaveBeenCalledTimes(2);
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: 'migration', organizationId: 'org', state },
      data: { state: terminal, completedAt: expect.any(Date) },
    });
    expect(emit).toHaveBeenCalledTimes(1);
  },
);
