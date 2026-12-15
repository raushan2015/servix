// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import {
  generatePartitions,
  verifyPartitionCoverage,
} from '../../src/modules/compute/planner/partition-engine.js';
import {
  buildPartitionDag,
  analyzeDag,
  evaluateReadiness,
} from '../../src/modules/compute/planner/dag-engine.js';
import { planWholeWorkload } from '../../src/modules/compute/planner/whole-workload-planner.js';
import { aggregatePartitionResults } from '../../src/modules/compute/planner/result-aggregator.js';
import { digestJson } from '../../src/modules/compute/adapters/integrity.js';

const nodes = [
  { nodeId: 'fast', effectiveCpuMillicores: 4000 },
  { nodeId: 'slow', effectiveCpuMillicores: 1000 },
];
describe('partition planning', () => {
  it.each([
    'item',
    'range',
    'byte_range',
    'file',
    'application_defined',
    'dependency_aware',
  ] as const)('covers %s exactly', (strategy) => {
    const domain = {
      strategy,
      total: 100,
      files: strategy === 'file' ? Array.from({ length: 100 }, (_, i) => String(i)) : undefined,
    };
    const { partitions } = generatePartitions({ ...domain, nodes });
    expect(partitions.map((p) => p.end - p.start)).toEqual([80, 20]);
    expect(verifyPartitionCoverage(domain, partitions.reverse()).valid).toBe(true);
    if (strategy === 'file') {
      partitions[0].files![0] = '0';
      expect(verifyPartitionCoverage(domain, partitions).valid).toBe(false);
    }
    if (strategy === 'byte_range') {
      partitions[0].offsetStart = 81;
      expect(verifyPartitionCoverage(domain, partitions).valid).toBe(false);
    }
  });
  it('reports gaps, overlaps, and non-integer endpoints', () => {
    const domain = { strategy: 'range' as const, total: 10 };
    const { partitions } = generatePartitions({ ...domain, nodes });
    for (const start of [7, 9, 8.5]) {
      const check = verifyPartitionCoverage(domain, [partitions[0], { ...partitions[1], start }]);
      expect(check.valid).toBe(false);
      if (start === 7) expect(check.overlaps.length).toBe(1);
      if (start === 9) expect(check.gaps.length).toBe(1);
    }
  });
  it('applies capacity and throughput, hard size and concurrency bounds, and overhead floors', () => {
    const request = {
      strategy: 'range' as const,
      total: 100,
      nodes: [
        { ...nodes[0], capacityShare: 0.5 },
        { ...nodes[1], historicalThroughput: 2 },
      ],
    };
    expect(generatePartitions(request).partitions[0].end).toBe(50);
    const bounded = generatePartitions({
      ...request,
      maxPartitionSize: 30,
      minPartitionSize: 20,
      maxConcurrentPartitions: 2,
    });
    expect(bounded.partitions).toHaveLength(4);
    expect(bounded.maxConcurrentPartitions).toBe(2);
    expect(() =>
      generatePartitions({ ...request, maxPartitionSize: 20, maxPartitions: 4 }),
    ).toThrow();
    expect(
      generatePartitions({ ...request, perItemMs: 1, minEstimatedDurationMs: 60 }).partitions,
    ).toHaveLength(1);
    expect(
      generatePartitions({
        ...request,
        perItemMs: 1,
        transferMsPerPartition: 8,
        maxTransferOverheadPct: 10,
      }).partitions,
    ).toHaveLength(1);
    expect(() =>
      generatePartitions({
        ...request,
        perItemMs: 1,
        transferMsPerPartition: 20,
        maxTransferOverheadPct: 10,
      }),
    ).toThrow();
  });
});
describe('DAG', () => {
  const dag = buildPartitionDag({
    prepareMs: 5,
    partitions: [
      { id: 'a', durationMs: 20 },
      { id: 'b', durationMs: 40 },
    ],
    aggregateMs: 10,
    validateMs: 3,
  });
  it('takes the longest branch at a stage barrier', () => {
    expect(analyzeDag(dag).criticalPathMs).toBe(58);
    expect(analyzeDag(dag).order.at(-1)).toBe('validate');
  });
  it('reports a real cycle trace and rejects unknown dependencies', () => {
    expect(() =>
      analyzeDag([
        { id: 'a', durationMs: 1, dependsOn: ['b'] },
        { id: 'b', durationMs: 2, dependsOn: ['a'] },
      ]),
    ).toThrow(/a -> b -> a|b -> a -> b/);
    expect(() => analyzeDag(dag.slice(1))).toThrow(/dependency/i);
  });
  it('propagates failures and respects completion conditions', () => {
    const state = evaluateReadiness(
      [...dag, { id: 'cleanup', dependsOn: ['a'], condition: 'always', durationMs: 1 }],
      { prepare: 'succeeded', a: 'failed' },
    );
    expect(state.ready).toEqual(['b', 'cleanup']);
    expect(state.blocked).toEqual(['aggregate', 'validate']);
  });
});
const network = { confidence: 'measured' as const, bytesPerSec: 1e8, latencyMs: 1 };
const request = {
  local: { nodeId: 'origin', executionMs: 12000 },
  remotes: nodes.map((n) => ({ ...n, executionMs: 12000, network })),
  remotelyExecutable: true,
  partitionable: true,
  totalItems: 120,
  inputBytes: 1e6,
  outputBytes: 1e5,
};
describe('whole workload', () => {
  it('does not budget more parallelism than the job permits', () => {
    const remotes = request.remotes.map(n => ({ ...n, concurrency: 16 }));
    const plan = planWholeWorkload({ ...request, remotes, maxPartitions: 1 });
    expect(plan.chosenPlan).toBe('local_only');
    expect(plan.candidates.filter(c => c.feasible).map(c => c.plan)).toEqual([
      'local_only', 'complete_remote_offload',
    ]);
    expect(() => planWholeWorkload({ ...request, maxPartitions: 0 })).toThrow();
  });
  it('prices each split as one partition per participating host', () => {
    const remotes = request.remotes.map(n => ({ ...n, concurrency: 16 }));
    const plan = planWholeWorkload({ ...request, remotes, maxPartitions: 2 });
    const split = plan.candidates.find(c => c.plan === 'local_plus_one_remote')!;
    expect(split.criticalExecutionMs).toBe(6000);
    expect(plan.candidates.find(c => c.plan === 'local_plus_multi_remote')?.feasible).toBe(false);
  });
  it('compares all five and uses heterogeneous parallel critical execution', () => {
    const r = planWholeWorkload(request);
    expect(r.candidates).toHaveLength(5);
    expect(r.chosenPlan).toBe('local_plus_multi_remote');
    expect(r.candidates.find((c) => c.plan === r.chosenPlan)!.estimatedMs).toBeLessThan(5000);
    expect(r.reasons.join(' ')).toMatch(/sav/i);
  });
  it.each(['unknown', 'estimated'] as const)(
    'refuses %s links with local capacity',
    (confidence) => {
      expect(
        planWholeWorkload({
          ...request,
          remotes: request.remotes.map((n) => ({ ...n, network: { ...network, confidence } })),
        }).chosenPlan,
      ).toBe('local_only');
    },
  );
  it('prices contention, queue, concurrency and cached input', () => {
    const cost = (factor: number, cached = false) =>
      planWholeWorkload({
        ...request,
        inputArtifacts: [{ sha256: 'x', bytes: 1e6 }],
        remotes: request.remotes.map((n) => ({ ...n, cachedDigests: cached ? ['x'] : [] })),
        sharedBottleneckFactor: factor,
      }).candidates.find((c) => c.plan === 'remote_only')!.estimatedMs;
    expect(cost(3)).toBeGreaterThan(cost(1));
    expect(cost(1, true)).toBeLessThan(cost(1));
    expect(planWholeWorkload({ ...request, inputBytes: 1e12 }).chosenPlan).toBe('local_only');
    expect(
      planWholeWorkload({ ...request, local: { ...request.local, concurrency: 4, queueMs: 70 } })
        .candidates[0].estimatedMs,
    ).toBeGreaterThanOrEqual(3070);
  });
  it('requires both thresholds and excludes undeclared splitting', () => {
    for (const [local, remote] of [
      [10000, 9200],
      [600, 400],
      [10000, 5000],
    ]) {
      const r = planWholeWorkload({
        ...request,
        partitionable: false,
        local: { nodeId: 'l', executionMs: local },
        remotes: [{ nodeId: 'r', executionMs: remote, network }],
      });
      expect(r.chosenPlan).toBe(remote === 5000 ? 'complete_remote_offload' : 'local_only');
    }
    expect(planWholeWorkload({ ...request, remotelyExecutable: false }).chosenPlan).toBe(
      'local_only',
    );
  });
});
describe('aggregation fences', () => {
  const required = ['a', 'b'].map((partitionId) => ({
    partitionId,
    activeAttemptId: 'current',
    claimVersion: 2,
  }));
  const parts = required.map(({ partitionId }, i) => ({
    partitionId,
    attemptId: 'current',
    claimVersion: 2,
    idempotencyKey: partitionId,
    data: i + 1,
    checksumSha256: digestJson(i + 1),
  }));
  const run = (partials: typeof parts) =>
    aggregatePartitionResults({
      strategy: 'associative_numeric',
      operation: 'sum',
      required,
      partials,
    });
  it('checks both fences before accepting a result', () => {
    for (const change of [{ attemptId: 'old' }, { claimVersion: 1 }]) {
      expect(() => run([parts[0], { ...parts[1], ...change }])).toThrow(/fence/i);
    }
  });
  it('rejects duplicate IDs, idempotency keys and corrupt results', () => {
    expect(() => run([...parts, parts[0]])).toThrow(/duplicate/i);
    expect(() => run([parts[0], { ...parts[1], idempotencyKey: 'a' }])).toThrow(/duplicate/i);
    expect(() => run([{ ...parts[0], data: 42 }, parts[1]])).toThrow(/checksum/i);
  });
  it('withholds output until all required parts succeeded', () => {
    expect(run(parts.slice(0, 1))).toMatchObject({ complete: false, missing: ['b'] });
    expect(run(parts.reverse())).toMatchObject({
      complete: true,
      output: 3,
      checksumSha256: digestJson(3),
    });
  });
});

it('builds partition dependencies and rejects cycles across groups', () => {
  const req = { nodes, total: 10, strategy: 'dependency_aware' as const };
  expect(generatePartitions({ ...req, dependencies: { 9: [1] } }).partitions[1].dependsOn).toEqual([
    'p0',
  ]);
  expect(() => generatePartitions({ ...req, dependencies: { 1: [9], 9: [1] } })).toThrow(/cycle/i);
});
it('verifies ordered results and parent checksum and fences reported failures', () => {
  const required = ['first', 'second'].map((partitionId) => ({
    partitionId,
    activeAttemptId: 'x',
    claimVersion: 1,
  }));
  const partials = required
    .map(({ partitionId }) => ({
      partitionId,
      attemptId: 'x',
      claimVersion: 1,
      idempotencyKey: partitionId,
      data: [partitionId],
      checksumSha256: digestJson([partitionId]),
    }))
    .reverse();
  const req = { strategy: 'record_merge' as const, required, partials };
  expect(aggregatePartitionResults(req)).toMatchObject({
    complete: true,
    output: ['first', 'second'],
  });
  expect(() => aggregatePartitionResults({ ...req, expectedChecksumSha256: 'bad' })).toThrow(
    /checksum/i,
  );
  const failures = [
    {
      partitionId: 'first',
      claimVersion: 1,
      attemptId: 'x',
      idempotencyKey: 'first',
      reason: 'input missing',
    },
  ];
  expect(
    aggregatePartitionResults({ ...req, partials: partials.slice(0, 1), failures }),
  ).toMatchObject({ complete: false, failures, missing: [] });
});
it('uses historical measurements and falls back to remote when local capacity is unavailable', () => {
  const remotes = request.remotes.map((n) => ({
    ...n,
    network: { ...network, confidence: 'historical' as const },
  }));
  expect(
    planWholeWorkload({ ...request, remotes, local: { ...request.local, feasible: false } })
      .chosenPlan,
  ).toBe('remote_only');
  expect(
    planWholeWorkload({ ...request, remotes: [], local: { ...request.local, feasible: false } })
      .chosenPlan,
  ).toBeNull();
});

it('combines averages from sums and counts, and requires explicit media assembly', () => {
  const required = ['a', 'b'].map((partitionId) => ({
    partitionId,
    activeAttemptId: 'x',
    claimVersion: 1,
  }));
  const partials = required.map(({ partitionId }, i) => {
    const data = i ? { sum: 8, count: 1 } : { sum: 12, count: 3 };
    return {
      partitionId,
      attemptId: 'x',
      claimVersion: 1,
      idempotencyKey: partitionId,
      data,
      checksumSha256: digestJson(data),
    };
  });
  expect(
    aggregatePartitionResults({
      required,
      partials,
      strategy: 'associative_numeric',
      operation: 'avg',
    }),
  ).toMatchObject({ complete: true, output: 5 });
  expect(() =>
    aggregatePartitionResults({ required, partials, strategy: 'media_assembly' }),
  ).toThrow(/assembly/i);
  expect(
    aggregatePartitionResults({
      required,
      partials,
      strategy: 'custom',
      combine: (parts) => parts.length,
    }),
  ).toMatchObject({ complete: true, output: 2 });
});

it('charges the entire startup payload for each remote host regardless of the split ratio', () => {
  const startup = { sha256: 'runner', bytes: 500_000 };
  const split = (cachedDigests: string[]) => planWholeWorkload({
    ...request, inputBytes: 0, fixedInputArtifact: startup,
    remotes: request.remotes.map(n => ({ ...n, cachedDigests, network: { ...network, bytesPerSec: 1e6 } })),
  }).candidates.find(c => c.plan === 'local_plus_one_remote')!;
  expect(split([]).inputTransferMs - split(['runner']).inputTransferMs).toBe(500);
});
