// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it, vi } from 'vitest';
import { ComputeWorkloadOrchestratorService } from '../../src/modules/compute/workloads/workload-orchestrator.service.js';
import { ComputeSchedulerService } from '../../src/modules/compute/scheduler/scheduler.service.js';
import type { AuthenticatedPeerContext } from '../../src/modules/connect/shared/peer-auth.guard.js';
import { submitComputeWorkloadSchema } from '@servix/validation';

function peerCtx(overrides?: Partial<AuthenticatedPeerContext['peer']>): AuthenticatedPeerContext {
  return {
    identity: {
      id: 'ident-host',
      organizationId: 'org-1',
      installationId: 'host-inst',
      displayName: 'Host',
      publicKeyPem: '',
      fingerprint: 'fp',
      certificatePem: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never,
    peer: {
      id: 'peer-1',
      organizationId: 'org-1',
      peerInstallationId: 'peer-a',
      displayName: 'Peer A',
      baseUrl: 'https://peer-a.local',
      inboundPermissions: [
        'compute:workloads:execute',
        'compute:assistance:request',
        'compute:artifacts:transfer',
      ],
      outboundPermissions: [],
      status: 'connected',
      ...(overrides ?? {}),
    } as never,
  };
}

function makeOrchestrator(overrides?: {
  prisma?: Record<string, unknown>;
  scheduler?: Record<string, unknown>;
  policy?: Record<string, unknown>;
  peerClient?: Record<string, unknown>;
  artifactTransfer?: Record<string, unknown>;
}) {
  const prisma: Record<string, unknown> = {
    computeWorkload: {
      count: vi.fn().mockResolvedValue(0),
      findUnique: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({}),
    },
    computeWorkloadEvent: { create: vi.fn().mockResolvedValue({}) },
    computeNodeInventory: { findUnique: vi.fn().mockResolvedValue({ arch: 'x86_64' }) },
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    $executeRaw: vi.fn().mockResolvedValue(1),
    $queryRaw: vi.fn().mockResolvedValue([]),
    ...(overrides?.prisma ?? {}),
  };

  const scheduler = {
    ensureConfig: vi.fn().mockResolvedValue({
      resourceSharingEnabled: true,
      mode: 'automatic_assistance',
      contributionEnabled: true,
      consumptionEnabled: true,
      workStealingEnabled: true,
      maxInboundPerPeer: 5,
      allowedProviders: [],
      allowedConsumers: [],
    }),
    evaluateOverload: vi.fn().mockResolvedValue({
      state: 'overloaded',
      queuedCount: 2,
      activeLocalCount: 2,
      reasons: ['cpu_overload'],
    }),
    ...(overrides?.scheduler ?? {}),
  };

  const policy = {
    ensureLocalPolicy: vi.fn().mockResolvedValue({
      enabled: true,
      emergencyStopActive: false,
      allowImagePull: false,
      approvedRegistries: [],
      approvedImagePatterns: [],
    }),
    ...(overrides?.policy ?? {}),
  };

  const orchestrator = new ComputeWorkloadOrchestratorService(
    { NODE_ENV: 'test' } as never,
    prisma as never,
    { ensureIdentity: vi.fn().mockResolvedValue({ installationId: 'host-inst', organizationId: 'org-1' }) } as never,
    policy as never,
    scheduler as never,
    {} as never,
    {} as never,
    (overrides?.artifactTransfer ?? {}) as never,
    {} as never,
    {} as never,
    {} as never,
    { post: vi.fn().mockResolvedValue({}) } as never,
    (overrides?.peerClient ?? {}) as never,
    { seal: (s: string) => s, open: (s: string) => s } as never,
    { emit: vi.fn() } as never,
  );

  return { orchestrator, prisma, scheduler, policy };
}

describe('Phase 4.1 Hardening Unit Tests', () => {
  it('submitComputeWorkloadSchema defaults to conservative non-distributable semantics', () => {
    const parsed = submitComputeWorkloadSchema.parse({
      name: 'unknown-job',
      image: 'alpine:3.20',
      imageDigest: `sha256:${'a'.repeat(64)}`,
      command: ['echo', 'hi'],
    });
    expect(parsed.capabilities).toEqual(['local_only', 'non_preemptible', 'stateful']);
    expect(parsed.distributionStrategy).toBe('local_only');
    expect(parsed.maxRetries).toBe(0);
    expect(parsed.workStealEligible).toBe(false);
    expect(parsed.sideEffects).toBe('unknown');
    expect(parsed.idempotent).toBe(false);
    expect(parsed.duplicateExecutionTolerant).toBe(false);
    expect(parsed.stateOwnership).toBe('external_stateful');
    expect(parsed.checkpointSupport).toBe('none');
    expect(parsed.preemptionBehavior).toBe('none');
    expect(parsed.dataLocality).toBe('strict_local');
  });

  it('rejects incoming peer workload when resourceSharingEnabled is false', async () => {
    const { orchestrator } = makeOrchestrator({
      scheduler: {
        ensureConfig: vi.fn().mockResolvedValue({ resourceSharingEnabled: false }),
      },
    });

    await expect(
      orchestrator.handleIncomingPeerWorkload(peerCtx(), {
        workloadId: '11111111-1111-4111-8111-111111111111',
        reservationId: '22222222-2222-4222-8222-222222222222',
        originInstallationId: 'peer-a',
        attemptNumber: 1,
        hopCount: 1,
        spec: {
          name: 'remote-task',
          category: 'batch_processing',
          runtime: 'docker',
          image: 'alpine:3.20',
          imageDigest: `sha256:${'a'.repeat(64)}`,
          command: ['echo', 'ok'],
          arguments: [],
          inputArtifacts: [],
          outputDeclarations: [],
          cpuMillicores: 500,
          memoryBytes: 64 * 1024 * 1024,
          storageBytes: 64 * 1024 * 1024,
          pidsLimit: 64,
          maxDurationSec: 60,
          priority: 50,
          networkAccess: 'none',
          allowedDestinations: [],
          capabilities: ['remotely_executable', 'stateless', 'idempotent', 'preemptible', 'restartable'],
          distributionStrategy: 'remote_allowed',
          maxRetries: 1,
          sideEffects: 'none',
          idempotent: true,
          duplicateExecutionTolerant: true,
          stateOwnership: 'shared_stateless',
          checkpointSupport: 'none',
          preemptionBehavior: 'terminate_and_retry',
          dataLocality: 'any',
        } as never,
      }),
    ).rejects.toThrow(/disabled resource sharing/i);
  });

  it('rejects replayed completed/running peer workload with 409 WORKLOAD_ALREADY_EXECUTED', async () => {
    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      computeSchedulerConfig: { findUnique: async () => ({ resourceSharingEnabled: true }) },
      computeReservation: {
        findUnique: vi.fn().mockResolvedValue({
          id: '22222222-2222-4222-8222-222222222222',
          organizationId: 'org-1',
          requestingInstallationId: 'peer-a',
          destinationInstallationId: 'host-inst', runtime: 'docker', workloadCategory: 'batch_processing',
          state: 'accepted',
          expiresAt: new Date(Date.now() + 60_000),
          cpuMillicores: 1000,
          memoryBytes: 128n * 1024n * 1024n,
        }),
      },
      computeWorkload: {
        count: async () => 0,
        findUnique: vi.fn().mockResolvedValue({
          id: '11111111-1111-4111-8111-111111111111',
          organizationId: 'org-1', state: 'completed',
          remoteOriginPeerInstallationId: 'peer-a',
        }),
      },
    };
    const { orchestrator } = makeOrchestrator({
      prisma: {
        $transaction: vi.fn(async (cb: (t: unknown) => Promise<unknown>) => cb(tx)),
      },
    });

    await expect(
      orchestrator.handleIncomingPeerWorkload(peerCtx(), {
        workloadId: '11111111-1111-4111-8111-111111111111',
        reservationId: '22222222-2222-4222-8222-222222222222',
        originInstallationId: 'peer-a',
        attemptId: '33333333-3333-4333-8333-333333333333',
        attemptNumber: 1,
        hopCount: 1,
        spec: {
          name: 'remote-task',
          category: 'batch_processing',
          runtime: 'docker',
          image: 'alpine:3.20',
          imageDigest: `sha256:${'a'.repeat(64)}`,
          command: ['echo', 'ok'],
          arguments: [],
          inputArtifacts: [],
          outputDeclarations: [],
          cpuMillicores: 500,
          memoryBytes: 64 * 1024 * 1024,
          storageBytes: 64 * 1024 * 1024,
          pidsLimit: 64,
          maxDurationSec: 60,
          priority: 50,
          networkAccess: 'none',
          allowedDestinations: [],
          capabilities: ['remotely_executable', 'stateless', 'idempotent', 'preemptible', 'restartable'],
          distributionStrategy: 'remote_allowed',
          maxRetries: 1,
          sideEffects: 'none',
          idempotent: true,
          duplicateExecutionTolerant: true,
          stateOwnership: 'shared_stateless',
          checkpointSupport: 'none',
          preemptionBehavior: 'terminate_and_retry',
          dataLocality: 'any',
        } as never,
      }),
    ).rejects.toThrow(/Replay denied/);
  });

  it('rejects work-steal request with spoofed requestingInstallationId', async () => {
    const { orchestrator } = makeOrchestrator();
    await expect(
      orchestrator.handlePeerStealRequest(peerCtx({ peerInstallationId: 'peer-a' }), {
        requestingInstallationId: 'peer-evil',
        availableCpuMillicores: 4000,
        availableMemoryBytes: 4 * 1024 ** 3,
        supportedRuntimes: ['docker'],
        maxTasks: 1,
      }),
    ).rejects.toThrow(/does not match authenticated peer identity/);
  });

  it('filters out tasks with unmet dependencies, wrong arch, or unapproved allowedDestinations during work steal', async () => {
    const workloadMap = new Map<string, Record<string, unknown>>([
      [
        'wl-unmet-dep',
        {
          id: 'wl-unmet-dep',
          name: 'dep-wait',
          category: 'batch_processing',
          runtime: 'docker',
          image: 'alpine:3.20',
          imageDigest: null,
          command: ['echo', '1'],
          arguments: [],
          envVarsEncrypted: null,
          inputArtifacts: [],
          outputDeclarations: [],
          cpuMillicores: 500,
          memoryBytes: 64n * 1024n * 1024n,
          storageBytes: 64n * 1024n * 1024n,
          diskReadBps: null,
          diskWriteBps: null,
          pidsLimit: 64,
          requiredArch: 'x86_64',
          maxDurationSec: 60,
          priority: 50,
          capabilities: ['remotely_executable', 'stateless', 'idempotent', 'restartable'],
          distributionStrategy: 'work_stealable',
          networkAccess: 'none',
          allowedDestinations: [],
          maxRetries: 1,
          hopCount: 0,
          dataLocality: 'any',
          sideEffects: 'none',
          idempotent: true,
          dependencies: [{ dependsOnWorkload: { id: 'dep-0', state: 'running' } }],
        },
      ],
      [
        'wl-wrong-arch',
        {
          id: 'wl-wrong-arch',
          name: 'arm-only',
          category: 'batch_processing',
          runtime: 'docker',
          image: 'alpine:3.20',
          imageDigest: null,
          command: ['echo', '2'],
          arguments: [],
          envVarsEncrypted: null,
          inputArtifacts: [],
          outputDeclarations: [],
          cpuMillicores: 500,
          memoryBytes: 64n * 1024n * 1024n,
          storageBytes: 64n * 1024n * 1024n,
          diskReadBps: null,
          diskWriteBps: null,
          pidsLimit: 64,
          requiredArch: 'arm64',
          maxDurationSec: 60,
          priority: 50,
          capabilities: ['remotely_executable', 'stateless', 'idempotent'],
          distributionStrategy: 'work_stealable',
          networkAccess: 'none',
          allowedDestinations: [],
          maxRetries: 0,
          hopCount: 0,
          dataLocality: 'any',
          sideEffects: 'none',
          idempotent: true,
          dependencies: [],
        },
      ],
      [
        'wl-other-dest',
        {
          id: 'wl-other-dest',
          name: 'dest-restricted',
          category: 'batch_processing',
          runtime: 'docker',
          image: 'alpine:3.20',
          imageDigest: null,
          command: ['echo', '3'],
          arguments: [],
          envVarsEncrypted: null,
          inputArtifacts: [],
          outputDeclarations: [],
          cpuMillicores: 500,
          memoryBytes: 64n * 1024n * 1024n,
          storageBytes: 64n * 1024n * 1024n,
          diskReadBps: null,
          diskWriteBps: null,
          pidsLimit: 64,
          requiredArch: 'x86_64',
          maxDurationSec: 60,
          priority: 50,
          capabilities: ['remotely_executable', 'stateless', 'idempotent'],
          distributionStrategy: 'work_stealable',
          networkAccess: 'none',
          allowedDestinations: ['peer-b'],
          maxRetries: 0,
          hopCount: 0,
          dataLocality: 'any',
          sideEffects: 'none',
          idempotent: true,
          dependencies: [],
        },
      ],
    ]);

    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([
        { id: 'wl-unmet-dep' },
        { id: 'wl-wrong-arch' },
        { id: 'wl-other-dest' },
      ]),
      computeWorkload: {
        findUnique: vi.fn(({ where }: { where: { id: string } }) => Promise.resolve(workloadMap.get(where.id) ?? null)),
        update: vi.fn(),
      },
      computeWorkloadEvent: { create: vi.fn() },
    };

    const { orchestrator } = makeOrchestrator({
      prisma: {
        computeWorkload: {
          findMany: vi.fn().mockResolvedValue([...workloadMap.values()]),
        },
        $transaction: vi.fn(async (cb: (t: unknown) => Promise<unknown>) => cb(tx)),
      },
    });

    const res = await orchestrator.handlePeerStealRequest(peerCtx({ peerInstallationId: 'peer-a' }), {
      availableCpuMillicores: 4000,
      availableMemoryBytes: 4 * 1024 ** 3,
      availableStorageBytes: 10 * 1024 ** 3,
      arch: 'x86_64',
      supportedRuntimes: ['docker'],
      maxTasks: 3,
    });
    expect(res.claimed).toEqual([]);
    expect(tx.computeWorkload.update).not.toHaveBeenCalled();
  });

  it('ignores fenced attempts in finalizeSuccess', async () => {
    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      computeWorkload: {
        findUnique: vi.fn().mockResolvedValue({ id: 'wl-1', state: 'running', activeAttemptId: 'att-1' }),
        update: vi.fn(),
      },
      computeExecutionAttempt: {
        findUnique: vi.fn().mockResolvedValue({ id: 'att-1', fenced: true }),
        update: vi.fn(),
      },
    };
    const { orchestrator } = makeOrchestrator({
      prisma: {
        $transaction: vi.fn(async (cb: (t: unknown) => Promise<unknown>) => cb(tx)),
      },
    });

    await (orchestrator as unknown as {
      finalizeSuccess: (orgId: string, wid: string, aid: string, res: unknown) => Promise<void>;
    }).finalizeSuccess('org-1', 'wl-1', 'att-1', {
      exitCode: 0,
      cleanupStatus: 'verified',
      logs: 'stale output',
      outputFiles: [],
      batchId: null,
      actorInstallationId: 'peer-a',
    });

    expect(tx.computeExecutionAttempt.update).not.toHaveBeenCalled();
    expect(tx.computeWorkload.update).not.toHaveBeenCalled();
  });

  it.each(['lost response', 'cancel while staging'])('protects remote dispatch on %s', async (scenario) => {
    const workload = {
      id: 'wl', state: 'scheduling', claimVersion: 1, executionInstallationId: 'peer-a',
      originInstallationId: 'host-inst', retryCount: 0, maxRetries: 2, gpuMemoryBytes: 0n,
    };
    const write = vi.fn(async ({ data }) => { Object.assign(workload, data); return workload; });
    const updateMany = vi.fn(async ({ where, data }) => {
      if (typeof where.state === 'string' && where.state !== workload.state) return { count: 0 };
      Object.assign(workload, data);
      return { count: 1 };
    });
    const callTrustedPeer = vi.fn(async ({ path }) => {
      if (path.endsWith('/reservations')) return { data: { id: 'res', state: 'accepted' } };
      if (path.endsWith('/release')) return { data: {} };
      throw new Error('503 response lost after admission');
    });
    const { orchestrator } = makeOrchestrator({
      peerClient: { callTrustedPeer },
      artifactTransfer: { stageInputsOnPeer: async () => {
        if (scenario === 'cancel while staging') workload.state = 'cancel_requested';
        return { inputs: [] };
      } },
      prisma: {
        computeWorkload: { findUnique: async () => workload, update: write, updateMany },
        connectPeer: { findUnique: async () => ({ ...peerCtx().peer, trustStatus: 'trusted' }) },
        computeExecutionAttempt: {
          count: async () => 0, create: async () => ({ id: 'attempt' }),
          update: vi.fn().mockResolvedValue({}), updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      },
    });
    await orchestrator.executeRemoteAttempt('org-1', 'wl', 'peer-1');
    const paths = callTrustedPeer.mock.calls.map(([request]) => request.path);
    if (scenario === 'lost response') {
      expect(workload.state).toBe('outcome_unknown');
      expect(paths.some((path) => path.endsWith('/release'))).toBe(false);
    } else {
      expect(workload.state).toBe('cancelled');
      expect(paths.some((path) => path.endsWith('/workloads'))).toBe(false);
    }
  });

  it('refuses auto-retry when outcomeUnknown=true and workload is not duplicateExecutionTolerant', async () => {
    const updateWorkload = vi.fn().mockResolvedValue({});
    const { orchestrator } = makeOrchestrator({
      prisma: {
        computeExecutionAttempt: { update: vi.fn().mockResolvedValue({}) },
        computeWorkload: { update: updateWorkload, findUnique: async () => ({ activeAttemptId: 'att-1', state: 'running' }) },
        computeWorkloadEvent: { create: vi.fn().mockResolvedValue({}) },
      },
    });

    await (orchestrator as unknown as {
      handleAttemptInterruption: (orgId: string, wl: Record<string, unknown>, reason: string, extra?: Record<string, unknown>) => Promise<void>;
    }).handleAttemptInterruption(
      'org-1',
      {
        id: 'wl-unknown',
        name: 'payment-sync',
        batchId: null,
        originInstallationId: 'host-inst',
        state: 'running',
        hopCount: 0,
        retryCount: 0,
        maxRetries: 3,
        idempotent: true,
        duplicateExecutionTolerant: false,
        sideEffects: 'idempotent_external',
        capabilities: ['remotely_executable', 'restartable'],
      },
      'Network dropped while awaiting peer completion',
      { attemptId: 'att-1', outcomeUnknown: true },
    );

    expect(updateWorkload).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ state: 'outcome_unknown' }),
      }),
    );
  });

  it('preserves pending reclaim through a restart and stale admin requests', async () => {
    const update = vi.fn();
    const config = { id: 'cfg', configRevision: 7, resourceSharingEnabled: false, pendingSharingAction: 'reclaim' };
    const scheduler = new ComputeSchedulerService(
      { computeSchedulerConfig: { findUnique: async () => config, update } } as never,
      {} as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never,
    );
    for (const resourceSharingEnabled of [true, false]) {
      const input = { resourceSharingEnabled, drainAction: 'drain' as const };
      const conflict = { response: { code: 'SHARING_SYNC_PENDING' } };
      await expect(scheduler.toggleResourceSharing('org', input)).rejects.toMatchObject(conflict);
      await expect(scheduler.updateConfig('org', input)).rejects.toMatchObject(conflict);
    }
    expect(update).not.toHaveBeenCalled();
  });

  it('toggleResourceSharing(false, reclaim) revokes accepted peer reservations and releases only incoming reservations and outbound replicas', async () => {
    const clearCleanup = vi.fn().mockResolvedValue({ count: 1 });
    const updateManyWorkload = vi.fn().mockResolvedValue({ count: 1 });
    const updateManyResv = vi.fn().mockResolvedValue({ count: 1 });
    const hostPost = vi.fn().mockResolvedValue({ resourceSharingEnabled: false, configRevision: 2 });
    const executeInternal = vi.fn().mockResolvedValue({ state: 'released' });
    const drain = vi.fn().mockResolvedValue(undefined);
    const startupReconcile = vi.fn().mockResolvedValue(undefined);
    const refreshLocalSnapshot = vi.fn().mockResolvedValue(undefined);

    const baseRow = {
      id: 'cfg-1',
      organizationId: 'org-1',
      installationId: 'host-inst',
      resourceSharingEnabled: true,
      mode: 'automatic_assistance',
      consumptionEnabled: true,
      assistanceEnabled: true,
      workStealingEnabled: true,
      allowedProviders: [],
      cpuOverloadThresholdPct: 80,
      memoryOverloadThresholdMb: 1024,
      cpuPsiOverloadThreshold: 25,
      memoryPsiOverloadThreshold: 20,
      ioPsiOverloadThreshold: 20,
      networkUtilizationThresholdPct: 85,
      diskLatencyThresholdMs: 50,
      minStorageFreePct: 10,
      queueBacklogThreshold: 3,
      queueWaitThresholdSec: 30,
      sustainedSampleCount: 2,
      cooldownSec: 60,
      recoveryHysteresisSec: 30,
      maxInboundPerPeer: 5,
      minEstimatedBenefitMs: 250,
      minEstimatedImprovementPct: 10,
      currentOverloadState: 'normal',
      overloadSince: null,
      lastAssistanceAt: null,
      lastEvaluatedAt: null,
      configRevision: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const scheduler = new ComputeSchedulerService(
      {
        computeSchedulerConfig: {
          findUnique: vi.fn().mockResolvedValue(baseRow),
          updateMany: clearCleanup,
          update: vi.fn().mockResolvedValue({
            ...baseRow,
            pendingSharingAction: 'reclaim',
            resourceSharingEnabled: false,
            configRevision: 2,
          }),
        },
        computeWorkload: { updateMany: updateManyWorkload },
        computeServiceReplica: { findMany: vi.fn().mockResolvedValue([{ id: 'rep-out-1' }]) },
        computeReservation: {
          updateMany: updateManyResv,
          findMany: vi.fn().mockResolvedValue([
            { id: 'res-in-1', allocation: { id: 'alloc-in-1', workloadCategory: 'batch_processing' } },
          ]),
        },
      } as never,
      { ensureIdentity: vi.fn().mockResolvedValue({ installationId: 'host-inst', organizationId: 'org-1' }) } as never,
      { refreshLocalSnapshot, startupReconcile } as never,
      {} as never,
      {} as never,
      { post: hostPost } as never,
      { emit: vi.fn() } as never,
      { executeInternal } as never,
    );
    scheduler.registerReplicaDrain(drain);

    const view = await scheduler.toggleResourceSharing('org-1', {
      resourceSharingEnabled: false,
      drainAction: 'reclaim',
    });

    expect(view.resourceSharingEnabled).toBe(false);
    expect(view.appliedSharingRevision).toBe(2);
    expect(clearCleanup).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'cfg-1', configRevision: 2, pendingSharingAction: 'reclaim' },
    }));
    expect(updateManyWorkload).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ originInstallationId: 'host-inst', state: 'scheduling' }) }),
    );
    expect(updateManyResv).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ destinationInstallationId: 'host-inst', state: 'accepted' }),
        data: expect.objectContaining({ state: 'revoked' }),
      }),
    );
    expect(executeInternal).toHaveBeenCalledWith('res-in-1', 'org-1');
    expect(drain).toHaveBeenCalledWith('org-1', 'rep-out-1', 'reclaim');
    expect(startupReconcile).not.toHaveBeenCalled();
    clearCleanup.mockClear();
    drain.mockRejectedValueOnce(new Error('peer unavailable'));
    const pending = { ...baseRow, resourceSharingEnabled: false, configRevision: 2, pendingSharingAction: 'reclaim' };
    await expect(scheduler.reconcileSharing(pending as never)).rejects.toThrow();
    expect(clearCleanup).not.toHaveBeenCalled();
    await scheduler.reconcileSharing(pending as never);
    expect(clearCleanup).toHaveBeenCalledTimes(1);
    hostPost.mockRejectedValueOnce(new Error('Agent unavailable'));
    await expect(scheduler.reconcileSharing({ ...baseRow, configRevision: 3 } as never)).rejects.toThrow();
    vi.spyOn(scheduler, 'reconcileSharing').mockRejectedValueOnce(new Error('Agent unavailable'));
    await expect(scheduler.toggleResourceSharing('org-1', {
      resourceSharingEnabled: false, drainAction: 'reclaim',
    })).rejects.toThrow();
    expect(refreshLocalSnapshot).toHaveBeenCalled();
  });
});
