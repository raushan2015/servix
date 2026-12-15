// Author: RAUSHAN KUMAR CHAUDHARY
import { submitComputeWorkloadSchema } from '@servix/validation';
import { expect, it, vi } from 'vitest';
import { ComputeWorkloadOrchestratorService } from '../../src/modules/compute/workloads/workload-orchestrator.service.js';

const task = submitComputeWorkloadSchema.parse({
  name: 'batch-task', image: 'alpine@sha256:' + 'a'.repeat(64), imageDigest: 'sha256:' + 'a'.repeat(64),
});

it('rejects a conflicting submission key before publishing any tasks in an ordered batch', async () => {
  const emit = vi.fn();
  const create = vi.fn(async () => ({ id: 'batch' }));
  const supervisor = Object.assign(Object.create(ComputeWorkloadOrchestratorService.prototype), {
    identityService: { ensureIdentity: async () => ({ installationId: 'origin' }) },
    prisma: { computeWorkloadBatch: { create } }, bus: { emit },
  });
  const duplicate = { ...task, idempotencyKey: 'same-task' };
  await expect(supervisor.submitBatch('org', 'owner', {
    name: 'ordered', tasks: [task, duplicate, duplicate], preserveOrder: true,
  })).rejects.toMatchObject({ response: { code: 'BATCH_TASK_CONFLICT' } });
  expect(create).not.toHaveBeenCalled();
  expect(emit).not.toHaveBeenCalled();
});

it('does not report failure or completion while a remote outcome is unknown', async () => {
  const update = vi.fn();
  const rows = [{ state: 'completed' }, { state: 'outcome_unknown' }];
  const prisma = {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
    $executeRaw: async () => 1,
    computeWorkload: {
      findMany: async () => rows,
      groupBy: async () => rows.map(r => ({ ...r, _count: { _all: 1 } })),
    },
    computeWorkloadBatch: { update },
  };
  const supervisor = Object.assign(Object.create(ComputeWorkloadOrchestratorService.prototype), { prisma });
  await supervisor.refreshBatchSummary('org', 'batch');
  expect(update).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ completedTasks: 1, failedTasks: 0, status: 'running', completedAt: null }),
  }));
});
