#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
// Controlled Phase 4.1 General-Purpose Matrix, Equivalent-Workload Cooperative Benchmarks,
// Network-Aware Slow-vs-Fast Comparison, and Simulated Production Service Protection Validation.
// Prerequisites: pnpm --filter @servix/types --filter @servix/validation --filter @servix/api --filter @servix/host-agent build
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { cpus, release, totalmem, type } from 'node:os';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import {
  evaluateOverloadState,
  scoreCandidateNodes,
} from '../apps/api/dist/modules/compute/scheduler/shared/scheduler-engine.js';
import { ComputeCgroupManager } from '../apps/host-agent/dist/compute/cgroups/cgroup-manager.js';
import { ComputeArtifactStore } from '../apps/host-agent/dist/compute/isolation/artifact-store.js';
import { DockerWorkloadDriver } from '../apps/host-agent/dist/compute/runtime/docker-driver.js';
import { dockerCommand } from '../apps/host-agent/dist/compute/runtime/docker-inspect.js';

const MiB = 1024 ** 2;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = (f) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * f) - 1))];
  return {
    count: sorted.length,
    min: Number((sorted[0] ?? 0).toFixed(3)),
    p50: Number((rank(0.5) ?? 0).toFixed(3)),
    p95: Number((rank(0.95) ?? 0).toFixed(3)),
    max: Number((sorted.at(-1) ?? 0).toFixed(3)),
  };
}

async function resolveTestImage() {
  for (const ref of ['python:3.12-alpine', 'python:3-alpine', 'alpine']) {
    const res = await dockerCommand(['image', 'inspect', '--format', '{{index .RepoDigests 0}}', ref]);
    if (res.code === 0 && res.out.trim().includes('@sha256:')) return res.out.trim();
  }
  return null;
}

async function execContainerTask(driver, root, spec) {
  const id = spec.allocationId;
  const start = performance.now();
  await driver.prepare(spec);
  let collect = { files: [] };
  let cleanupMs = 0;
  try {
    let st = await driver.start(id);
    const deadline = performance.now() + spec.maxDurationSec * 1000;
    while (st.state === 'running' && performance.now() < deadline) {
      await sleep(15);
      st = await driver.getStatus(id);
    }
    assert.equal(st.state, 'exited', `container ${id} did not exit cleanly (state=${st.state})`);
    assert.equal(st.exitCode, 0, `container ${id} exited non-zero (${st.exitCode})`);
    collect = await driver.collectResults(id, { includeContent: true, maxBytes: 512 * 1024 });
  } finally {
    const cStart = performance.now();
    const proof = await driver.terminate(id);
    cleanupMs = performance.now() - cStart;
    assert.ok(proof.ok, proof.error ?? `cleanup unverified for ${id}`);
  }
  return { elapsedMs: performance.now() - start, cleanupMs, files: collect.files };
}

async function runGeneralPurposeMatrix(driver, root, image) {
  const [repo, digest] = image.split('@');
  const results = [];

  // 1. Image transformation (PPM grayscale conversion)
  const ppmHeader = 'P3\n4 4\n255\n';
  const pixels = Array.from({ length: 16 }, (_, i) => `${(i * 15) % 256} ${(i * 30) % 256} ${(i * 45) % 256}`).join('\n');
  const ppmIn = Buffer.from(`${ppmHeader}${pixels}\n`);
  const expectedGray = `${ppmHeader}${Array.from({ length: 16 }, (_, i) => {
    const r = (i * 15) % 256;
    const g = (i * 30) % 256;
    const b = (i * 45) % 256;
    const y = Math.floor((299 * r + 587 * g + 114 * b) / 1000);
    return `${y} ${y} ${y}`;
  }).join('\n')}\n`;
  const imgOut = await execContainerTask(driver, root, {
    allocationId: `mtx-img-${randomUUID().slice(0, 8)}`,
    image,
    imageDigest: digest,
    networkAccess: 'none',
    cpuMillicores: 300,
    memoryBytes: 48 * MiB,
    maxStorageBytes: 8 * MiB,
    pidsLimit: 16,
    maxDurationSec: 30,
    maxLogBytes: 4096,
    inputs: [{ relativePath: 'in.ppm', sha256: sha256(ppmIn), dataBase64: ppmIn.toString('base64') }],
    command: [
      'python3',
      '-c',
      "lines=open('/workspace/inputs/in.ppm').read().splitlines()\nout=lines[:3]\nfor l in lines[3:]:\n r,g,b=map(int,l.split()); y=(299*r+587*g+114*b)//1000; out.append(f'{y} {y} {y}')\nopen('/workspace/outputs/gray.ppm','w').write('\\n'.join(out)+'\\n')",
    ],
  });
  assert.equal(imgOut.files[0]?.sha256, sha256(expectedGray));
  results.push({ category: 'image_processing', verified: true, elapsedMs: Number(imgOut.elapsedMs.toFixed(1)), cleanupMs: Number(imgOut.cleanupMs.toFixed(1)) });

  // 2. Numerical computation (sieve of Eratosthenes count up to 100,000)
  const numOut = await execContainerTask(driver, root, {
    allocationId: `mtx-num-${randomUUID().slice(0, 8)}`,
    image,
    imageDigest: digest,
    networkAccess: 'none',
    cpuMillicores: 300,
    memoryBytes: 48 * MiB,
    maxStorageBytes: 8 * MiB,
    pidsLimit: 16,
    maxDurationSec: 30,
    maxLogBytes: 4096,
    inputs: [],
    command: [
      'python3',
      '-c',
      "n=100000; s=[1]*(n+1); s[0]=s[1]=0\nfor p in range(2,int(n**0.5)+1):\n if s[p]: s[p*p:n+1:p]=[0]*len(range(p*p,n+1,p))\nopen('/workspace/outputs/primes.txt','w').write(str(sum(s)))",
    ],
  });
  assert.equal(numOut.files[0]?.sha256, sha256('9592'));
  results.push({ category: 'scientific_numerical', verified: true, elapsedMs: Number(numOut.elapsedMs.toFixed(1)), cleanupMs: Number(numOut.cleanupMs.toFixed(1)) });

  // 3. Dataset CSV -> grouped JSON aggregation
  const csvIn = Buffer.from('dept,amount\nops,10\nops,25\nml,40\nml,60\n');
  const expectedJson = JSON.stringify({ ml: 100, ops: 35 });
  const csvOut = await execContainerTask(driver, root, {
    allocationId: `mtx-csv-${randomUUID().slice(0, 8)}`,
    image,
    imageDigest: digest,
    networkAccess: 'none',
    cpuMillicores: 300,
    memoryBytes: 48 * MiB,
    maxStorageBytes: 8 * MiB,
    pidsLimit: 16,
    maxDurationSec: 30,
    maxLogBytes: 4096,
    inputs: [{ relativePath: 'data.csv', sha256: sha256(csvIn), dataBase64: csvIn.toString('base64') }],
    command: [
      'python3',
      '-c',
      "import csv,json\nd={}\nfor r in csv.DictReader(open('/workspace/inputs/data.csv')): d[r['dept']]=d.get(r['dept'],0)+int(r['amount'])\nopen('/workspace/outputs/summary.json','w').write(json.dumps(d,sort_keys=True,separators=(',',':')))",
    ],
  });
  assert.equal(csvOut.files[0]?.sha256, sha256(expectedJson));
  results.push({ category: 'dataset_transformation', verified: true, elapsedMs: Number(csvOut.elapsedMs.toFixed(1)), cleanupMs: Number(csvOut.cleanupMs.toFixed(1)) });

  // 4. File compression (large binary compressed inside Python zlib & verified via Node inflateSync)
  const rawBlob = Buffer.from(Array.from({ length: 4096 }, (_, i) => `record-${i % 32}-servix-compute-matrix\n`).join(''));
  const compRef = deflateSync(rawBlob, { level: 6 });
  const compOut = await execContainerTask(driver, root, {
    allocationId: `mtx-zip-${randomUUID().slice(0, 8)}`,
    image,
    imageDigest: digest,
    networkAccess: 'none',
    cpuMillicores: 300,
    memoryBytes: 48 * MiB,
    maxStorageBytes: 16 * MiB,
    pidsLimit: 16,
    maxDurationSec: 30,
    maxLogBytes: 4096,
    inputs: [{ relativePath: 'blob.bin', sha256: sha256(rawBlob), dataBase64: rawBlob.toString('base64') }],
    command: [
      'python3',
      '-c',
      "import zlib; d=open('/workspace/inputs/blob.bin','rb').read(); open('/workspace/outputs/blob.z','wb').write(zlib.compress(d,6))",
    ],
  });
  const decompressed = inflateSync(Buffer.from(compOut.files[0].dataBase64, 'base64'));
  assert.equal(sha256(decompressed), sha256(rawBlob));
  assert.ok(compOut.files[0].sizeBytes < rawBlob.length && compRef.length < rawBlob.length);
  results.push({ category: 'file_compression', verified: true, inputBytes: rawBlob.length, compressedBytes: compOut.files[0].sizeBytes, elapsedMs: Number(compOut.elapsedMs.toFixed(1)), cleanupMs: Number(compOut.cleanupMs.toFixed(1)) });

  // 5. Media segment PCM normalization (16-bit LE frame gain + digest verification)
  const samples = Buffer.alloc(1024);
  for (let i = 0; i < 512; i++) samples.writeInt16LE((i % 200) * 100, i * 2);
  const expectedNorm = Buffer.alloc(1024);
  for (let i = 0; i < 512; i++) expectedNorm.writeInt16LE(Math.trunc(samples.readInt16LE(i * 2) / 2), i * 2);
  const mediaOut = await execContainerTask(driver, root, {
    allocationId: `mtx-av-${randomUUID().slice(0, 8)}`,
    image,
    imageDigest: digest,
    networkAccess: 'none',
    cpuMillicores: 300,
    memoryBytes: 48 * MiB,
    maxStorageBytes: 8 * MiB,
    pidsLimit: 16,
    maxDurationSec: 30,
    maxLogBytes: 4096,
    inputs: [{ relativePath: 'seg.pcm', sha256: sha256(samples), dataBase64: samples.toString('base64') }],
    command: [
      'python3',
      '-c',
      "import struct; raw=open('/workspace/inputs/seg.pcm','rb').read(); vals=[v//2 for (v,) in struct.iter_unpack('<h',raw)]; open('/workspace/outputs/norm.pcm','wb').write(struct.pack('<'+'h'*len(vals),*vals))",
    ],
  });
  assert.equal(mediaOut.files[0]?.sha256, sha256(expectedNorm));
  results.push({ category: 'media_segment_processing', verified: true, elapsedMs: Number(mediaOut.elapsedMs.toFixed(1)), cleanupMs: Number(mediaOut.cleanupMs.toFixed(1)) });

  void repo;
  return results;
}

async function runEquivalentConcurrencyBench(driver, root, image, taskCount, concurrency) {
  const digest = image.split('@')[1];
  let idx = 0;
  const times = [];
  const startWall = performance.now();
  async function worker() {
    while (idx < taskCount) {
      const n = ++idx;
      const r = await execContainerTask(driver, root, {
        allocationId: `eq-c${concurrency}-${n}-${randomUUID().slice(0, 6)}`,
        image,
        imageDigest: digest,
        networkAccess: 'none',
        cpuMillicores: 250,
        memoryBytes: 32 * MiB,
        maxStorageBytes: 8 * MiB,
        pidsLimit: 12,
        maxDurationSec: 30,
        maxLogBytes: 4096,
        inputs: [],
        command: ['python3', '-c', `s=sum(i*i for i in range(${50000 + n})); open('/workspace/outputs/o.txt','w').write(str(s))`],
      });
      times.push(r.elapsedMs);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  const wallMs = performance.now() - startWall;
  return {
    taskCount,
    concurrency,
    wallMs: Number(wallMs.toFixed(1)),
    throughputTasksPerSec: Number((taskCount / (wallMs / 1000)).toFixed(2)),
    taskLatencyMs: summarize(times),
  };
}

function benchmarkNetworkAwareGate() {
  const req = {
    cpuMillicores: 500,
    memoryBytes: 64 * MiB,
    storageBytes: 64 * MiB,
    runtime: 'docker',
    requiredArch: process.arch,
    maxDurationSec: 10,
    priority: 50,
    inputBytes: 8 * MiB,
    outputBytes: 1 * MiB,
    capabilities: ['remotely_executable', 'independently_executable', 'stateless'],
    distributionStrategy: 'offload_single',
    sideEffects: 'none',
    idempotent: true,
    dataLocality: 'any',
    allowedDestinations: [],
    hopCount: 0,
  };
  const makeNode = (throughputBps, rttMs, netClass) => ({
    resourceSharingEnabled: true,
    mode: 'balanced_execution',
    consumptionEnabled: true,
    allowedProviders: [],
    localOverloaded: true,
    minEstimatedBenefitMs: 250,
    minEstimatedImprovementPct: 10,
    networkMetrics: {
      peerId: 'p1',
      peerInstallationId: 'peer-1',
      displayName: 'Peer 1',
      connectionClass: netClass,
      rttMs,
      jitterMs: 1,
      packetLossPct: 0,
      throughputBytesPerSec: throughputBps,
      measurementSource: 'measured',
      measuredAt: new Date().toISOString(),
    },
    node: {
      installationId: 'peer-1',
      serverName: 'Peer 1',
      isLocal: false,
      connectionState: 'online',
      stale: false,
      contributionEnabled: true,
      protectionState: 'normal',
      enforcementSupported: true,
      inventory: { arch: process.arch, capabilities: { dockerIsolationSupported: true }, cpu: { utilizationPct: 15, psiSomeAvg10: 0, effectiveMillicores: 8000 }, memory: { availableBytes: 8192 * MiB } },
      capacity: { eligible: true, eligibleCpuMillicores: 4000, eligibleMemoryBytes: 4096 * MiB, eligibleStorageBytes: 8192 * MiB, activeWorkloadsCount: 0 },
    },
  });

  const localNode = {
    resourceSharingEnabled: true,
    mode: 'balanced_execution',
    consumptionEnabled: true,
    allowedProviders: [],
    localOverloaded: true,
    minEstimatedBenefitMs: 250,
    minEstimatedImprovementPct: 10,
    node: {
      installationId: 'local',
      serverName: 'Local',
      isLocal: true,
      connectionState: 'online',
      stale: false,
      contributionEnabled: false,
      protectionState: 'normal',
      enforcementSupported: true,
      inventory: { arch: process.arch, capabilities: { dockerIsolationSupported: true }, cpu: { utilizationPct: 92, psiSomeAvg10: 35, effectiveMillicores: 2000 }, memory: { availableBytes: 1024 * MiB } },
      capacity: { eligible: false, eligibleCpuMillicores: 0, eligibleMemoryBytes: 0, eligibleStorageBytes: 0, activeWorkloadsCount: 4 },
    },
  };

  const fastLan = scoreCandidateNodes({ ...req, localQueueDepth: 6 }, [localNode, makeNode(125 * MiB, 0.8, 'lan')]);
  const slowWan = scoreCandidateNodes({ ...req, localQueueDepth: 6 }, [localNode, makeNode(512 * 1024, 160, 'internet')]);
  const fastPeer = fastLan.all.find((c) => c.installationId === 'peer-1');
  const slowPeer = slowWan.all.find((c) => c.installationId === 'peer-1');
  return {
    fastLanRemoteEligible: fastLan.selected?.installationId === 'peer-1',
    fastLanEstimatedLocalMs: fastPeer?.estimatedLocalCompletionMs,
    fastLanEstimatedRemoteMs: fastPeer?.estimatedRemoteCompletionMs,
    slowWanRemoteEligible: slowWan.selected?.installationId === 'peer-1',
    slowWanEstimatedLocalMs: slowPeer?.estimatedLocalCompletionMs,
    slowWanEstimatedRemoteMs: slowPeer?.estimatedRemoteCompletionMs,
    slowWanRejectionReason: slowPeer?.rejectionReason,
  };
}

async function runSimulatedProductionProtectionTest(driver, image) {
  const digest = image.split('@')[1];
  const srv = createHttpServer((_req, res) => {
    let acc = 0;
    for (let i = 0; i < 200_000; i++) acc += (i * 31) % 97;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, acc }));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const addr = srv.address();
  const baseUrl = `http://127.0.0.1:${addr.port}/`;

  const probeLatency = async (count) => {
    const samples = [];
    for (let i = 0; i < count; i++) {
      const t0 = performance.now();
      const res = await fetch(baseUrl);
      await res.arrayBuffer();
      samples.push(performance.now() - t0);
    }
    return summarize(samples);
  };

  try {
    const baseline = await probeLatency(20);
    // Start 2 cgroup-confined compute tasks with memory/CPU load
    const hogs = ['hog-1', 'hog-2'].map((tag) => `${tag}-${randomUUID().slice(0, 6)}`);
    for (const id of hogs) {
      await driver.prepare({
        allocationId: id,
        image,
        imageDigest: digest,
        networkAccess: 'none',
        cpuMillicores: 400,
        memoryBytes: 64 * MiB,
        maxStorageBytes: 8 * MiB,
        pidsLimit: 16,
        maxDurationSec: 30,
        maxLogBytes: 4096,
        inputs: [],
        command: ['python3', '-c', 'x=0\nwhile True:\n x=(x+1)%1000000'],
      });
      await driver.start(id);
    }
    const underLoad = await probeLatency(20);

    // Trigger emergency reclamation & measure exact reclamation + production recovery latency
    const reclaimStart = performance.now();
    await Promise.all(hogs.map((id) => driver.terminate(id)));
    const reclaimMs = performance.now() - reclaimStart;
    const recovered = await probeLatency(20);
    return {
      baselineHttpLatencyMs: baseline,
      underCgroupComputeLoadMs: underLoad,
      reclamationDurationMs: Number(reclaimMs.toFixed(1)),
      recoveredHttpLatencyMs: recovered,
    };
  } finally {
    await new Promise((r) => srv.close(() => r()));
  }
}

async function main() {
  const image = await resolveTestImage();
  const root = await mkdtemp(fileURLToPath(new URL('../.bench-p41-', import.meta.url)));
  const cgroups = new ComputeCgroupManager({
    systemdSliceName: 'servix-compute.slice',
    cgroupfsBaseDir: `/sys/fs/cgroup/servix-benchp41-${process.pid}`,
  });
  const driver = new DockerWorkloadDriver(cgroups, () => [root]);
  const networkGate = benchmarkNetworkAwareGate();

  let matrix = null;
  let equivalentBench = null;
  let prodProtection = null;

  if (image && process.getuid?.() === 0) {
    matrix = await runGeneralPurposeMatrix(driver, root, image);
    const local1 = await runEquivalentConcurrencyBench(driver, root, image, 12, 1);
    const coop2 = await runEquivalentConcurrencyBench(driver, root, image, 12, 2);
    const coop3 = await runEquivalentConcurrencyBench(driver, root, image, 12, 3);
    equivalentBench = {
      identicalTaskCount: 12,
      localSingleWorker: local1,
      twoSlotConcurrent: coop2,
      threeSlotConcurrent: coop3,
      speedup2Over1: Number((local1.wallMs / coop2.wallMs).toFixed(2)),
      speedup3Over1: Number((local1.wallMs / coop3.wallMs).toFixed(2)),
    };
    prodProtection = await runSimulatedProductionProtectionTest(driver, image);
  }

  await rm(root, { recursive: true, force: true }).catch(() => undefined);
  const report = {
    measuredAt: new Date().toISOString(),
    environment: {
      os: type(),
      kernel: release(),
      arch: process.arch,
      logicalCpus: cpus().length,
      totalMemoryGiB: Number((totalmem() / 1024 ** 3).toFixed(2)),
      uid: process.getuid?.() ?? null,
      image,
      artifactStoreLoaded: Boolean(ComputeArtifactStore),
      overloadFnLoaded: Boolean(evaluateOverloadState),
    },
    networkGate,
    generalPurposeMatrix: matrix,
    equivalentWorkloadBenchmarks: equivalentBench,
    simulatedProductionProtection: prodProtection,
  };
  console.log(JSON.stringify(report, null, 2));
}

await main();
