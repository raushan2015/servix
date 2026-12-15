// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import {
  ScientificProcessingAdapter,
  executeScientificPartitionReference,
} from '../../src/modules/compute/adapters/scientific-processing.adapter.js';
import {
  FileProcessingAdapter,
  executeFilePartition,
} from '../../src/modules/compute/adapters/file-processing.adapter.js';
import {
  executeImageTransformReference,
} from '../../src/modules/compute/adapters/image-processing.adapter.js';
import { ComputeAdapterRegistryService } from '../../src/modules/compute/adapters/adapter-registry.service.js';
import { executePreparedPartition } from '../../src/modules/compute/adapters/partition-runner.js';
import { sha256, digestJson } from '../../src/modules/compute/adapters/integrity.js';
import { calculateCapacityBreakdown } from '../../src/modules/compute/shared/compute-calculator.js';

const execAsync = promisify(execFile);

const safeSemantics = {
  sideEffects: 'none' as const,
  duplicateExecutionTolerant: true,
  stateOwnership: 'shared_stateless' as const,
  dataLocality: 'any' as const,
  idempotent: true,
};

describe('Servix Compute Final Phase — Adapters, Packaged Runner & GPU Capacity', () => {
  it('registers all 5 general-purpose adapters in ComputeAdapterRegistryService', () => {
    const registry = new ComputeAdapterRegistryService();
    const ids = registry.listAdapters().map((a) => a.adapterId);
    expect(ids).toEqual(
      expect.arrayContaining([
        'image_processing',
        'dataset_processing',
        'media_processing',
        'scientific_processing',
        'file_processing',
      ]),
    );
  });

  it('partitions scientific computation accurately and preserves deterministic PRNG across partitions', async () => {
    const adapter = new ScientificProcessingAdapter();
    const spec = {
      ...safeSemantics,
      adapterId: 'scientific_processing',
      operation: 'monte_carlo_pi',
      input: { unitCount: 16, iterationsPerUnit: 500, seed: 1337 },
    };

    const fullRef = executeScientificPartitionReference(spec);
    const { partitions: parts } = adapter.createPartitions(spec, {
      nodes: [
        { nodeId: 'a', effectiveCpuMillicores: 2000 },
        { nodeId: 'b', effectiveCpuMillicores: 2000 },
      ],
    });
    expect(parts.length).toBe(2);

    const pOutputs = await Promise.all(
      parts.map((p, idx) => {
        const partial = executeScientificPartitionReference(spec, p);
        const raw = Buffer.from(JSON.stringify(partial));
        return adapter.collectPartialResults(p.partitionId, `att-${idx}`, [{ bytes: raw, sha256: sha256(raw) }]);
      }),
    );

    const agg = await adapter.aggregateResults(spec, pOutputs);
    const aggPi = Number(agg.output.result);
    const refPi = (4 * fullRef.accumulator) / fullRef.iterationsProcessed;
    expect(aggPi).toBeCloseTo(refPi, 10);
    expect(aggPi).toBeGreaterThan(2.9);
    expect(aggPi).toBeLessThan(3.4);

    // Numerical integration of 4 / (1 + x^2) over [0, 1] -> pi
    const intSpec = {
      ...safeSemantics,
      adapterId: 'scientific_processing',
      operation: 'numerical_integration',
      input: { unitCount: 1000, lowerBound: 0, upperBound: 1 },
    };
    const intPartial = executeScientificPartitionReference(intSpec);
    expect(intPartial.accumulator).toBeCloseTo(Math.PI, 5);

    // Prime range count [2, 30] -> 10 primes
    const primeSpec = {
      ...safeSemantics,
      adapterId: 'scientific_processing',
      operation: 'prime_range_count',
      input: { unitCount: 29, iterationsPerUnit: 1, rangeStart: 2 },
    };
    const primePartial = executeScientificPartitionReference(primeSpec);
    expect(primePartial.accumulator).toBe(10);
  });

  it('partitions file compression and checksum verification with lossless verification', async () => {
    const adapter = new FileProcessingAdapter();
    const files = Array.from({ length: 4 }, (_, i) => {
      const buf = Buffer.from(`servix-file-${i}-` + 'data-'.repeat(30));
      return {
        id: `f-${i}`,
        sha256: sha256(buf),
        bytes: buf.length,
        dataBase64: buf.toString('base64'),
      };
    });

    const spec = {
      ...safeSemantics,
      adapterId: 'file_processing',
      operation: 'compress_gzip',
      input: { files, compressionLevel: 6 },
    };

    const { partitions: parts } = adapter.createPartitions(spec, {
      nodes: [
        { nodeId: 'n1', effectiveCpuMillicores: 1000 },
        { nodeId: 'n2', effectiveCpuMillicores: 1000 },
      ],
    });
    expect(parts.length).toBe(2);

    const collected = await Promise.all(
      parts.map(async (p, idx) => {
        const partial = await executePreparedPartition('file_processing', p, tmpdir(), tmpdir());
        const raw = Buffer.from(JSON.stringify(partial));
        return adapter.collectPartialResults(p.partitionId, `att-${idx}`, [{ bytes: raw, sha256: sha256(raw) }]);
      }),
    );

    const agg = await adapter.aggregateResults(spec, collected);
    expect(agg.output.totalFiles).toBe(4);
    const outFiles = (agg.output as any).files as Array<{ id: string; dataBase64?: string; inputSha256: string }>;
    expect(outFiles).toHaveLength(4);
    for (let i = 0; i < 4; i++) {
      const compressed = Buffer.from(outFiles[i]!.dataBase64!, 'base64');
      const roundtrip = gunzipSync(compressed);
      expect(sha256(roundtrip)).toBe(files[i]!.sha256);
    }
  });

  it('handles pre-sliced image partition items cleanly without empty slice regression', async () => {
    const pixels = Buffer.concat([Buffer.from('P6\n2 2\n255\n'), Buffer.alloc(12, 128)]);
    const items = ['i0', 'i1', 'i2', 'i3'].map((id) => ({
      id,
      format: 'ppm' as const,
      bytes: pixels.length,
      dataBase64: pixels.toString('base64'),
      sha256: sha256(pixels),
    }));
    // Simulate a partition with start=2, end=4 where input.items has already been sliced to [i2, i3]
    const res = await executeImageTransformReference(
      {
        ...safeSemantics,
        adapterId: 'image_processing',
        operation: 'resize',
        input: { items: items.slice(2, 4), width: 1, height: 1 },
      },
      { partitionId: 'part-1', index: 1, strategy: 'item', start: 2, end: 4, estimatedCostMs: 10 },
    );
    expect(res.manifest.map((x) => x.id)).toEqual(['i2', 'i3']);
  });

  it('executes packaged self-contained runner.mjs using INPUT_DIR and OUTPUT_DIR mounts', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'servix-runner-unit-'));
    try {
      const inDir = join(dir, 'inputs');
      const outDir = join(dir, 'outputs');
      const runnerDest = join(dir, 'runner.mjs');
      await execAsync('mkdir', ['-p', inDir, outDir]);
      const builtRunner = await readFile(join(process.cwd(), 'docker/runner.mjs'), 'utf8');
      await writeFile(runnerDest, builtRunner);
      await writeFile(
        join(inDir, 'spec.json'),
        JSON.stringify({
          ...safeSemantics,
          adapterId: 'scientific_processing',
          operation: 'vector_dot_sum',
          input: { unitCount: 3, vectorA: [1, 2, 3], vectorB: [4, 5, 6] },
        }),
      );
      await writeFile(
        join(inDir, 'partition.json'),
        JSON.stringify({
          partitionId: 'p-0',
          index: 0,
          strategy: 'range',
          start: 0,
          end: 3,
          estimatedCostMs: 5,
          operation: 'vector_dot_sum',
          input: { unitCount: 3, vectorA: [1, 2, 3], vectorB: [4, 5, 6] },
        }),
      );
      await execAsync('node', [runnerDest, 'scientific_processing'], {
        env: { ...process.env, INPUT_DIR: inDir, OUTPUT_DIR: outDir },
      });
      const partial = JSON.parse(await readFile(join(outDir, 'partial.json'), 'utf8')) as { accumulator: number };
      expect(partial.accumulator).toBe(32);
      expect(digestJson(partial)).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('enforces opt-in GPU contribution defaults and subtracts allocated GPUs from eligible capacity', () => {
    const basePolicy = {
      enabled: true,
      mode: 'dynamic' as const,
      maxCpuMillicores: 4000,
      maxMemoryBytes: 4 * 1024 ** 3,
      maxStorageBytes: 20 * 1024 ** 3,
      maxConcurrentWorkloads: 4,
      minCpuHeadroomPct: 20,
      minAvailableMemoryBytes: 1024 ** 3,
      minFreeStorageBytes: 1024 ** 3,
      scheduleTimezone: 'UTC',
      scheduleWindows: [],
      emergencyStopActive: false,
      policyRevision: 1,
      lastAppliedRevision: 1,
      enforcementVerified: true,
    };
    const inv = {
      collectedAt: new Date().toISOString(),
      staleAfterSec: 30,
      osName: 'Linux',
      kernelVersion: '7.0.0',
      arch: 'x86_64',
      servixVersion: '1.2.0',
      computeProtocolVersion: '1.0',
      telemetryComplete: true,
      missingMetrics: [],
      cpu: {
        manufacturer: 'AMD',
        model: 'EPYC',
        arch: 'x86_64',
        physicalCores: 8,
        logicalProcessors: 8,
        effectiveMillicores: 8000,
        utilizationPct: 10,
        nonSharedDemandMillicores: 800,
        loadAvg1: 0.5,
        loadAvg5: 0.5,
        loadAvg15: 0.5,
        psiSomeAvg10: 0,
        frequencyMhz: 3000,
        temperatureCelsius: 40,
        affinityRestricted: false,
        existingQuotaMillicores: null,
      },
      memory: {
        totalBytes: 16 * 1024 ** 3,
        availableBytes: 12 * 1024 ** 3,
        usedBytes: 4 * 1024 ** 3,
        swapTotalBytes: 0,
        swapUsedBytes: 0,
        psiSomeAvg10: 0,
        psiFullAvg10: 0,
        existingLimitBytes: null,
      },
      storagePools: [
        { path: '/var/lib/servix/compute', filesystemType: 'ext4', totalBytes: 100 * 1024 ** 3, availableBytes: 80 * 1024 ** 3, usedBytes: 20 * 1024 ** 3, approved: true, mountDevice: '/dev/sda1' },
      ],
      network: { interfacesCount: 1, rxBytesPerSec: 0, txBytesPerSec: 0, utilizationPct: 5 },
      gpus: [
        { index: 0, deviceId: 'gpu-0', vendor: 'nvidia', model: 'RTX A4000', memoryTotalBytes: 16 * 1024 ** 3, driverVersion: '550.0', computeApi: 'cuda', driverAvailable: true, runtimeSupported: true },
        { index: 1, deviceId: 'gpu-1', vendor: 'nvidia', model: 'RTX A4000', memoryTotalBytes: 16 * 1024 ** 3, driverVersion: '550.0', computeApi: 'cuda', driverAvailable: true, runtimeSupported: true },
      ],
      capabilities: {
        cgroupsVersion: 'v2' as const,
        cgroupHierarchy: 'unified' as const,
        availableControllers: ['cpu', 'memory', 'io', 'pids'],
        systemdSupported: true,
        systemdVersion: '255',
        cgroupDelegationActive: true,
        cpuQuotaSupported: true,
        cpuWeightSupported: true,
        cpusetSupported: true,
        memoryMaxSupported: true,
        memoryHighSupported: true,
        memorySwapMaxSupported: true,
        ioMaxSupported: true,
        pidsMaxSupported: true,
        psiSupported: true,
        storageQuotaSupported: false,
        networkBandwidthSupported: false,
        restrictedHostSupported: true,
        dockerAvailable: true,
        dockerCgroupDriver: 'systemd',
        dockerIsolationSupported: true,
        kvmAvailable: true,
        libvirtAvailable: true,
        incusAvailable: false,
        criuAvailable: false,
        haproxyAvailable: false,
        unsupportedReasons: [],
      },
    };

    const disabledGpu = calculateCapacityBreakdown({
      policy: { ...basePolicy, gpuEnabled: false, approvedGpuIds: ['gpu-0', 'gpu-1'], maxGpuMemoryBytes: 32 * 1024 ** 3 },
      inventory: inv as any,
      committed: {
        committedCpuMillicores: 0,
        pendingCpuMillicores: 0,
        committedMemoryBytes: 0,
        pendingMemoryBytes: 0,
        committedStorageBytes: 0,
        pendingStorageBytes: 0,
        allocatedGpuIndices: [],
        committedGpuMemoryBytes: 0,
        activeWorkloadsCount: 0,
      },
      protectionState: 'normal',
    });
    expect(disabledGpu.eligibleGpuCount).toBe(0);
    expect(disabledGpu.eligibleGpuMemoryBytes).toBe(0);

    const blockedGpuEvenIfPolicyFlagSet = calculateCapacityBreakdown({
      policy: { ...basePolicy, gpuEnabled: true, approvedGpuIds: ['gpu-0', 'gpu-1'], maxGpuMemoryBytes: 24 * 1024 ** 3 },
      inventory: inv as any,
      committed: {
        committedCpuMillicores: 0,
        pendingCpuMillicores: 0,
        committedMemoryBytes: 0,
        pendingMemoryBytes: 0,
        committedStorageBytes: 0,
        pendingStorageBytes: 0,
        allocatedGpuIndices: [0],
        committedGpuMemoryBytes: 12 * 1024 ** 3,
        activeWorkloadsCount: 1,
      },
      protectionState: 'normal',
    });
    expect(blockedGpuEvenIfPolicyFlagSet.eligibleGpuCount).toBe(0);
    expect(blockedGpuEvenIfPolicyFlagSet.eligibleGpuMemoryBytes).toBe(0);
  });
});
