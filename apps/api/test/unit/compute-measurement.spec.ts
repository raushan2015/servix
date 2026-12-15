// Author: RAUSHAN KUMAR CHAUDHARY
import { createServer } from 'node:http';
import { expect, it, vi } from 'vitest';
import { ComputeBenchmarkService } from '../../src/modules/compute/benchmarks/benchmark.service.js';
import { ComputeServiceLoadBalancerService } from '../../src/modules/compute/services/service-load-balancer.service.js';

it('rejects unsupported benchmarks and suppresses speedup for a retained local plan', async () => {
  const submitLogicalWorkload = vi.fn(async () => ({
    id: 'bench-plan',
    state: 'completed',
    outputSummary: { count: 4, value: 10 },
    outputChecksumSha256: 'abc',
    measuredLocalBaselineMs: 100,
    measuredDistributedMs: null,
    actualDurationMs: 100,
    chosenPlan: 'local_only',
    totalTransferredBytes: 0,
    reason: 'local',
  }));
  const service = Object.assign(Object.create(ComputeBenchmarkService.prototype), {
    planner: { submitLogicalWorkload },
    resolveRunnerImage: async () => ({ image: 'node', imageDigest: 'sha256:' + 'a'.repeat(64) }),
    scheduler: { ensureConfig: async () => ({ resourceSharingEnabled: true }) },
    prisma: {
      computeWorkload: { aggregate: async () => ({ _sum: { prepDurationMs: 19 } }) },
      computeBenchmarkRun: {
        create: async ({ data }: { data: object }) => ({ ...data, createdAt: new Date() }),
      },
    },
    bus: { emit: vi.fn() },
  });
  const input = {
    suiteName: 'fixture',
    itemCount: 4,
    adapterId: 'dataset_processing',
    operation: 'sum',
    compareMode: 'both',
  };
  await expect(
    service.runControlledBenchmark('org', 'user', { ...input, operation: 'filter' }),
  ).rejects.toThrow();
  expect(submitLogicalWorkload).not.toHaveBeenCalled();
  const result = await service.runControlledBenchmark('org', 'user', input);
  expect(submitLogicalWorkload).toHaveBeenCalledTimes(2);
  expect(result.distributedDurationMs).toBeNull();
  expect(result.speedupRatio).toBeNull();
  expect(result.outputVerified).toBe(true);
  expect(result.prepOverheadMs).toBe(19);
});

it('settles promptly when a replica closes after sending a partial response', async () => {
  const server = createServer((_, res) => {
    res.writeHead(200, { 'content-length': 100 });
    res.write('incomplete');
    setTimeout(() => res.destroy(), 20);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server not bound');
    const lb = Object.create(ComputeServiceLoadBalancerService.prototype);
    await expect(
      Promise.race([
        lb.localLoopbackRequest('127.0.0.1', address.port, 'GET', '/'),
        new Promise((resolve) => setTimeout(() => resolve('stalled'), 1000)),
      ]),
    ).rejects.toThrow();
  } finally {
    server.close();
  }
});

it('separates RPC probe estimates from artifact samples and packet loss', async () => {
  const { ComputeNetworkMonitorService } =
    await import('../../src/modules/compute/scheduler/network-monitor.service.js');
  const monitor = new ComputeNetworkMonitorService({} as never, {} as never);
  const peer = {
    id: 'b',
    peerInstallationId: 'b',
    displayName: 'B',
    primaryAddress: 'http://localhost',
    lastLatencyMs: null,
  };
  monitor.recordTransferMeasurement(peer, {
    success: true,
    source: 'probe',
    durationMs: 100,
    bytes: 16384,
    rttMs: 100,
  });
  monitor.recordTransferMeasurement(peer, { success: false, source: 'probe' });
  expect(monitor.getPeerMetrics(peer)).toMatchObject({
    networkConfidence: 'estimated',
    packetLossPct: null,
  });
  monitor.recordTransferMeasurement(peer, {
    success: true,
    source: 'measured',
    durationMs: 1000,
    bytes: 1000000,
  });
  expect(monitor.getPeerMetrics(peer)).toMatchObject({
    networkConfidence: 'measured',
    throughputBytesPerSec: 1000000,
  });
});
