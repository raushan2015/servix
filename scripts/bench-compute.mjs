#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { detectComputeCapabilities } from '../apps/host-agent/dist/compute/capabilities/detect.js';
import { ComputeCgroupManager } from '../apps/host-agent/dist/compute/cgroups/cgroup-manager.js';
import { ComputeInventoryCollector } from '../apps/host-agent/dist/compute/inventory/collect.js';
import { ComputeProtectionEngine } from '../apps/host-agent/dist/compute/protection/engine.js';
import { History } from '../apps/host-agent/dist/history.js';
import { Overview } from '../apps/host-agent/dist/overview.js';
import { Sampler } from '../apps/host-agent/dist/sampler.js';
import { ComputeDiagnosticExecutor } from '../apps/host-agent/dist/compute/diagnostics/executor.js';

const GiB = 1024 ** 3;

async function main() {
  const stateDir = mkdtempSync(join(tmpdir(), 'servix-bench-'));
  try {
    const history = new History(5_000, stateDir);
    const sampler = new Sampler(history);
    await sampler.tick();
    const overview = new Overview(sampler);
    await overview.refresh();
    const cgroups = new ComputeCgroupManager({
      cgroupfsBaseDir: `/sys/fs/cgroup/servix-bench-${process.pid}`,
      systemdSliceName: 'servix-compute.slice',
    });
    const inventory = new ComputeInventoryCollector(overview, sampler);
    const executor = new ComputeDiagnosticExecutor(cgroups);
    const protection = new ComputeProtectionEngine(sampler, inventory, cgroups, executor, stateDir);
    await protection.init();

    const memStart = process.memoryUsage().rss;

    // 1. Capability detection latency
    const tCap0 = performance.now();
    for (let i = 0; i < 20; i++) await detectComputeCapabilities();
    const capMs = (performance.now() - tCap0) / 20;

    // 2. Inventory collection latency
    const tInv0 = performance.now();
    for (let i = 0; i < 10; i++) await inventory.collect({ approvedStoragePaths: [stateDir] });
    const invMs = (performance.now() - tInv0) / 10;

    // 3. Protection evaluation latency (autonomous local tick)
    await protection.syncPolicy({
      installationId: 'bench',
      enabled: true,
      emergencyStopActive: false,
      emergencyStopReason: null,
      protectionMode: 'balanced',
      maxCpuMillicores: 2000,
      maxMemoryBytes: 2 * GiB,
      maxDiskReadBps: null,
      maxDiskWriteBps: null,
      maxPids: 32,
      minCpuHeadroomPct: 25,
      minAvailableMemoryBytes: 1 * GiB,
      cpuPressureThresholdPct: 20,
      memoryPressureThresholdPct: 15,
      ioPressureThresholdPct: 30,
      recoveryStabilizationSec: 30,
      criticalServices: [],
      approvedStoragePaths: [stateDir],
      policyRevision: 1,
    });

    const tProt0 = performance.now();
    for (let i = 0; i < 50; i++) {
      await protection.evaluateOnce({
        productionCpuPct: 15 + (i % 60),
        availableMemoryBytes: 8 * GiB,
        cpuPressureAvg10: 1.0,
        memoryPressureAvg10: 0.2,
        ioPressureAvg10: 0.2,
        unhealthyServices: [],
      });
    }
    const protMs = (performance.now() - tProt0) / 50;

    // 4. Bounded diagnostic execution + cleanup latency
    const tDiag0 = performance.now();
    const diag = await executor.runDiagnostic({
      runId: 'bench-diag',
      allocationId: `bench-${process.pid}`,
      template: 'cpu_quota_verify',
      runtime: 'restricted_host',
      cpuMillicores: 400,
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 32 * 1024 * 1024,
      diskReadBps: null,
      diskWriteBps: null,
      pidsLimit: 16,
      durationSec: 2,
      approvedStoragePaths: [stateDir],
    });
    const diagTotalMs = performance.now() - tDiag0;

    const memEnd = process.memoryUsage().rss;

    console.log(
      JSON.stringify(
        {
          nodeVersion: process.version,
          platform: process.platform,
          arch: process.arch,
          capabilityDetectAvgMs: Number(capMs.toFixed(2)),
          inventoryCollectAvgMs: Number(invMs.toFixed(2)),
          protectionEvaluateAvgMs: Number(protMs.toFixed(2)),
          diagnostic2sWallMs: Number(diagTotalMs.toFixed(1)),
          diagnosticStatus: diag.status,
          diagnosticCleanup: diag.cleanupStatus,
          measuredCpuMillicores: diag.measurements.effectiveCpuMillicores,
          rssBeforeMb: Number((memStart / 1048576).toFixed(1)),
          rssAfterMb: Number((memEnd / 1048576).toFixed(1)),
        },
        null,
        2,
      ),
    );
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
