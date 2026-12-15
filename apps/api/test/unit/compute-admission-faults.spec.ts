// Author: RAUSHAN KUMAR CHAUDHARY
import { expect, it, vi } from 'vitest';
import { CreateComputeReservationCommand } from '../../src/modules/compute/reservations/commands/create-reservation.command.js';

function fixture() {
  const transaction = vi.fn();
  const bus = { emit: vi.fn() };
  const command = new CreateComputeReservationCommand({ $transaction: transaction } as never, {
    ensureLocalPolicy: async () => ({ installationId: 'node' }),
    refreshLocalSnapshot: async () => ({}),
  } as never, bus as never);
  const run = () => command.execute({ orgId: 'org', input: { idempotencyKey: 'one' } as never });
  return { command, run, transaction, bus };
}

it.each(['P2034', '40001', '55P03', 'P2028'])('bounds contention and exposes a safe admission refusal for %s', async (code) => {
  const { run, transaction, bus } = fixture();
  transaction.mockRejectedValue(Object.assign(new Error('Transaction already closed: expired transaction'), { code }));
  await expect(run()).rejects.toMatchObject({ response: { code: 'RESERVATION_CONTENTION' } });
  expect(transaction.mock.calls.length).toBeLessThanOrEqual(5);
  expect(bus.emit).not.toHaveBeenCalled();
});

it('does not classify a lost commit acknowledgement as a capacity refusal', async () => {
  const { run, transaction } = fixture();
  const error = Object.assign(new Error('unknown transaction result'), { code: 'P2028' });
  transaction.mockRejectedValue(error);
  await expect(run()).rejects.toBe(error);
  expect(transaction).toHaveBeenCalledTimes(1);
});

it('never overlaps reads inside a single interactive transaction', async () => {
  const { run, transaction } = fixture();
  let pending = 0;
  let peak = 0;
  const stop = new Error('scheduler read reached');
  const read = async () => {
    peak = Math.max(peak, ++pending);
    await Promise.resolve();
    pending--;
    return null;
  };
  transaction.mockImplementation((fn) => fn({
    $executeRaw: async () => 1,
    computeReservation: { findUnique: read },
    computeContributionPolicy: { findUniqueOrThrow: read },
    computeSchedulerConfig: { findUnique: async () => { await read(); throw stop; } },
  }));
  await expect(run()).rejects.toBe(stop);
  expect(peak).toBe(1);
});

it.each(['cpu', 'memory', 'storage'])('avoids creating a reservation under temporary local %s pressure', async resource => {
  const { command, transaction, bus } = fixture();
  const GiB = 1024 ** 3;
  const create = vi.fn();
  const inventory = {
    collectedAt: new Date().toISOString(), telemetryComplete: true, staleAfterSec: 30,
    capabilities: { cgroupsVersion: 'v2', cpuQuotaSupported: true, memoryMaxSupported: true },
    cpu: { effectiveMillicores: 4000, logicalProcessors: 4, nonSharedDemandMillicores: resource === 'cpu' ? 3700 : 0 },
    memory: { totalBytes: 4 * GiB, availableBytes: resource === 'memory' ? 0 : GiB, sharedUsageBytes: 0 },
    storagePools: [{ approved: true, totalBytes: 4 * GiB, availableBytes: resource === 'storage' ? 0 : GiB, sharedUsageBytes: 0 }],
  };
  transaction.mockImplementation(fn => fn({
    $executeRaw: async () => 1,
    computeReservation: { findUnique: async () => null, findMany: async () => [], create },
    computeContributionPolicy: { findUniqueOrThrow: async () => ({
      policyRevision: 1, maxConcurrentWorkloads: 4, maxCpuMillicores: 2000, maxMemoryBytes: GiB,
      maxStorageBytes: GiB, maxGpuMemoryBytes: 0,
    }) },
    computeSchedulerConfig: { findUnique: async () => null },
    computeCapacitySnapshot: { findUnique: async () => ({ protectionState: 'normal' }) },
    computeNodeInventory: { findUnique: async () => ({ inventory }) },
  }));
  await expect(command.execute({ orgId: 'org', selfOrigin: true, input: {
    idempotencyKey: 'local', workloadCategory: 'batch', runtime: 'docker', leaseSeconds: 120,
    cpuMillicores: 200, memoryBytes: GiB / 8, storageBytes: GiB / 8, pidsLimit: 16,
  } as never })).rejects.toMatchObject({ response: { code: 'RESERVATION_REJECTED', message: 'LOCAL_CAPACITY_BUSY' } });
  expect(create).not.toHaveBeenCalled();
  expect(bus.emit).not.toHaveBeenCalled();
});
