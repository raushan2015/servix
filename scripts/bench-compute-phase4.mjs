#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
// Build @servix/api and @servix/host-agent first, then run node scripts/bench-compute-phase4.mjs.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { cpus, release, totalmem, type } from 'node:os';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  evaluateOverloadState,
  scoreCandidateNodes,
} from '../apps/api/dist/modules/compute/scheduler/shared/scheduler-engine.js';
import { ComputeCgroupManager } from '../apps/host-agent/dist/compute/cgroups/cgroup-manager.js';
import { DockerWorkloadDriver } from '../apps/host-agent/dist/compute/runtime/docker-driver.js';
import { dockerCommand } from '../apps/host-agent/dist/compute/runtime/docker-inspect.js';

const MiB = 1024 ** 2;
const workloadCount = 10;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

function summarize(samples) {
  samples.sort((a, b) => a - b);
  const nearestRank = (fraction) => samples[Math.ceil(samples.length * fraction) - 1];
  return { p50: nearestRank(0.5), p95: nearestRank(0.95), max: samples.at(-1) };
}

function measure(iterations, nsPerUnit, run) {
  for (let i = 0; i < 250; i++) run();
  const samples = [];
  for (let i = 0; i < iterations; i++) {
    const start = process.hrtime.bigint();
    run();
    samples.push(Number(process.hrtime.bigint() - start) / nsPerUnit);
  }
  return { iterations, ...summarize(samples) };
}

// Fixed inputs keep telemetry collection and fixture construction outside the timed calls.
function benchmarkOverload() {
  const input = {
    config: {
      mode: 'automatic_assistance',
      consumptionEnabled: true,
      assistanceEnabled: true,
      cpuOverloadThresholdPct: 80,
      memoryOverloadThresholdMb: 512,
      cpuPsiOverloadThreshold: 20,
      queueBacklogThreshold: 3,
      queueWaitThresholdSec: 15,
      sustainedSampleCount: 2,
      recoveryHysteresisSec: 30,
    },
    telemetry: {
      cpuUtilizationPct: 92,
      cpuPressureAvg10: 38,
      availableMemoryBytes: 4096 * MiB,
      memoryPressureAvg10: 0,
      ioPressureAvg10: 0,
      queuedCount: 10,
      runningCount: 2,
      oldestQueueWaitSec: 20,
      activeRemoteOutCount: 0,
      activeRemoteInCount: 0,
    },
    previousState: 'elevated_demand',
    previousHits: 1,
    overloadSince: null,
  };
  const run = () => evaluateOverloadState(input);
  assert.equal(run().nextState, 'overloaded');
  return measure(5000, 1000, run);
}

function benchmarkScoring(nodes) {
  const ids = Array.from({ length: nodes }, (_, i) => 'peer-' + i);
  const request = {
    cpuMillicores: 200,
    memoryBytes: 32 * MiB,
    storageBytes: 8 * MiB,
    runtime: 'docker',
    requiredArch: process.arch,
    maxDurationSec: 30,
    priority: 5,
    inputBytes: MiB,
    capabilities: ['remotely_executable'],
    distributionStrategy: 'parallel_batch',
    allowedDestinations: ids,
    hopCount: 0,
  };
  const candidates = ids.map((id, i) => ({
    mode: 'balanced_execution',
    consumptionEnabled: true,
    allowedProviders: ids,
    localOverloaded: true,
    minEstimatedBenefitMs: 500,
    node: {
      installationId: id,
      serverName: id,
      isLocal: false,
      connectionState: 'online',
      stale: false,
      contributionEnabled: true,
      protectionState: 'normal',
      enforcementSupported: true,
      inventory: {
        arch: process.arch,
        capabilities: { dockerIsolationSupported: true },
        cpu: { utilizationPct: 20 + ((i * 13) % 50), psiSomeAvg10: i % 3 },
        memory: { availableBytes: 8192 * MiB },
      },
      capacity: {
        eligible: true,
        eligibleCpuMillicores: 2000,
        eligibleMemoryBytes: 4096 * MiB,
        eligibleStorageBytes: 8192 * MiB,
        activeWorkloadsCount: i % 4,
      },
    },
  }));
  const run = () => scoreCandidateNodes(request, candidates);
  assert.equal(run().all.filter((candidate) => candidate.eligible).length, nodes);
  return { nodes, ...measure(1000, 1_000_000, run) };
}

async function runWorkload(driver, image, n) {
  const id = randomUUID();
  const input = Buffer.from(String(n));
  const spec = {
    allocationId: id,
    image,
    networkAccess: 'none',
    cpuMillicores: 200,
    memoryBytes: 32 * MiB,
    maxStorageBytes: 8 * MiB,
    maxLogBytes: 4096,
    pidsLimit: 12,
    maxDurationSec: 30,
    inputs: [
      { relativePath: 'n.txt', sha256: sha256(input), dataBase64: input.toString('base64') },
    ],
    command: [
      'sh',
      '-ec',
      'x=$(cat /workspace/inputs/n.txt); printf "%s" "$((x * x + 7))" > /workspace/outputs/res.txt',
    ],
  };
  const start = performance.now();
  await driver.prepare(spec);
  let cleanupStart;
  try {
    let status = await driver.start(id);
    const deadline = performance.now() + spec.maxDurationSec * 1000;
    while (status.state === 'running' && performance.now() < deadline) {
      await sleep(10);
      status = await driver.getStatus(id);
    }
    assert.equal(status.state, 'exited');
    assert.equal(status.exitCode, 0);
    const { files } = await driver.collectResults(id);
    assert.equal(files.length, 1);
    assert.equal(files[0].relativePath, 'res.txt');
    assert.equal(files[0].sha256, sha256(String(n * n + 7)));
  } finally {
    cleanupStart = performance.now();
    const proof = await driver.terminate(id);
    assert.ok(proof.ok, proof.error ?? 'Cleanup unverified for ' + id);
  }
  const end = performance.now();
  return { totalMs: end - start, cleanupMs: end - cleanupStart };
}

async function benchmarkBatch(image, concurrency) {
  const root = await mkdtemp(fileURLToPath(new URL('../.bench-compute-phase4-', import.meta.url)));
  const groups = new ComputeCgroupManager({
    systemdSliceName: `servix-benchphase4${process.pid}.slice`,
    cgroupfsBaseDir: `/sys/fs/cgroup/servix-benchphase4${process.pid}`,
  });
  const driver = new DockerWorkloadDriver(groups, () => [root]);
  const results = [];
  let next = 1;
  async function worker() {
    while (next <= workloadCount) results.push(await runWorkload(driver, image, next++));
  }
  try {
    const start = performance.now();
    const workers = await Promise.allSettled(Array.from({ length: concurrency }, worker));
    const wallMs = performance.now() - start;
    for (const worker of workers) if (worker.status === 'rejected') throw worker.reason;
    assert.equal(results.length, workloadCount);
    assert.equal(driver.activeCount(), 0);
    const latency = (key) => summarize(results.map((item) => Number(item[key].toFixed(3))));
    return {
      concurrency,
      completed: results.length,
      wallMs: Number(wallMs.toFixed(3)),
      lifecycleMs: latency('totalMs'),
      cleanupMs: latency('cleanupMs'),
    };
  } finally {
    // Drain workers and verify teardown before deleting any directory that could contain mounts.
    if (driver.activeCount()) await driver.terminateAll('user');
    assert.equal(driver.activeCount(), 0, 'Unverified benchmark workspace retained at ' + root);
    await rm(root, { recursive: true, force: true });
  }
}

async function benchmarkDocker() {
  const images = await dockerCommand(
    [
      'image',
      'ls',
      '--digests',
      '--filter',
      'reference=alpine',
      '--format',
      '{{.Repository}}@{{.Digest}}',
    ],
    10_000,
  );
  if (images.code !== 0) return { skipped: true, reason: 'Local Docker inventory unavailable' };
  const image = images.out.split('\n').find((ref) => /^alpine@sha256:[a-f0-9]{64}$/.test(ref));
  if (!image) return { skipped: true, reason: 'No digest-pinned Alpine image cached locally' };
  return {
    image,
    sequential: await benchmarkBatch(image, 1),
    parallel: await benchmarkBatch(image, 4),
  };
}

async function main() {
  const processors = cpus();
  const host = {
    os: type(),
    kernel: release(),
    arch: process.arch,
    cpus: processors.length,
    cpuModel: processors[0]?.model,
    memTotalBytes: totalmem(),
  };
  const rssBeforeBytes = process.memoryUsage().rss;
  const evaluateOverloadStateUs = benchmarkOverload();
  const scoreCandidateNodesMs = [1, 5, 10].map(benchmarkScoring);
  const docker = await benchmarkDocker();
  const rssAfterBytes = process.memoryUsage().rss;
  console.log(
    JSON.stringify(
      {
        nodeVersion: process.version,
        host,
        evaluateOverloadStateUs,
        scoreCandidateNodesMs,
        docker,
        rssBeforeBytes,
        rssAfterBytes,
        rssDeltaBytes: rssAfterBytes - rssBeforeBytes,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
