import { randomUUID } from 'node:crypto';
import type {
  ComputeDiagnosticTemplate,
  ComputeExecutionRuntime,
  ComputeProtectionMode,
} from '@servix/types';
import type { Routes } from '../http.js';
import { detectComputeCapabilities } from './capabilities/detect.js';
import type { ComputeCgroupManager } from './cgroups/cgroup-manager.js';
import type { ComputeDiagnosticExecutor } from './diagnostics/executor.js';
import type { ComputeInventoryCollector } from './inventory/collect.js';
import type { ComputeProtectionEngine } from './protection/engine.js';

export function computeRoutes(deps: {
  inventory: ComputeInventoryCollector;
  cgroups: ComputeCgroupManager;
  executor: ComputeDiagnosticExecutor;
  protection: ComputeProtectionEngine;
}): Routes {
  return {
    'GET /v1/compute/capabilities': async () => detectComputeCapabilities(),

    'GET /v1/compute/inventory': async ({ url }) => {
      const pathsParam = url.searchParams.get('approvedStoragePaths');
      const approvedStoragePaths = pathsParam ? pathsParam.split(',').filter(Boolean) : [];
      return deps.inventory.collect({ approvedStoragePaths });
    },

    'GET /v1/compute/protection': async () => deps.protection.getSnapshot(),

    'POST /v1/compute/protection/evaluate': async ({ body }) => {
      const override = (body.simulatedOverride as Record<string, unknown> | undefined) ?? undefined;
      return deps.protection.evaluateOnce(override as Parameters<ComputeProtectionEngine['evaluateOnce']>[0]);
    },

    'POST /v1/compute/policy/sync': async ({ body }) => {
      return deps.protection.syncPolicy({
        installationId: String(body.installationId ?? 'local'),
        enabled: Boolean(body.enabled),
        emergencyStopActive: Boolean(body.emergencyStopActive),
        emergencyStopReason: typeof body.emergencyStopReason === 'string' ? body.emergencyStopReason : null,
        protectionMode: (body.protectionMode as ComputeProtectionMode) ?? 'balanced',
        maxCpuMillicores: Number(body.maxCpuMillicores ?? 0),
        maxMemoryBytes: Number(body.maxMemoryBytes ?? 0),
        maxDiskReadBps: body.maxDiskReadBps == null ? null : Number(body.maxDiskReadBps),
        maxDiskWriteBps: body.maxDiskWriteBps == null ? null : Number(body.maxDiskWriteBps),
        maxPids: Number(body.maxPids ?? 64),
        minCpuHeadroomPct: Number(body.minCpuHeadroomPct ?? 25),
        minAvailableMemoryBytes: Number(body.minAvailableMemoryBytes ?? 1073741824),
        cpuPressureThresholdPct: Number(body.cpuPressureThresholdPct ?? 20),
        memoryPressureThresholdPct: Number(body.memoryPressureThresholdPct ?? 15),
        ioPressureThresholdPct: Number(body.ioPressureThresholdPct ?? 30),
        recoveryStabilizationSec: Number(body.recoveryStabilizationSec ?? 30),
        criticalServices: Array.isArray(body.criticalServices) ? body.criticalServices.map(String) : [],
        approvedStoragePaths: Array.isArray(body.approvedStoragePaths) && body.approvedStoragePaths.length
          ? body.approvedStoragePaths.map(String)
          : ['/var/lib/servix/compute'],
        policyRevision: Number(body.policyRevision ?? 1),
      });
    },

    'POST /v1/compute/emergency-stop': async ({ body }) => {
      const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Administrator emergency stop';
      return deps.protection.activateEmergencyStop(reason);
    },

    'POST /v1/compute/emergency-stop/clear': async () => {
      return deps.protection.clearEmergencyStop();
    },

    'POST /v1/compute/reconcile': async () => {
      return deps.protection.reconcileOnStartup();
    },

    'POST /v1/compute/diagnostics/run': async ({ body }) => {
      const runId = typeof body.runId === 'string' ? body.runId : randomUUID();
      const allocationId = typeof body.allocationId === 'string' ? body.allocationId : randomUUID();
      return deps.executor.runDiagnostic({
        runId,
        allocationId,
        template: body.template as ComputeDiagnosticTemplate,
        runtime: (body.runtime as ComputeExecutionRuntime) ?? 'restricted_host',
        cpuMillicores: Number(body.cpuMillicores ?? 500),
        memoryBytes: Number(body.memoryBytes ?? 128 * 1024 * 1024),
        storageBytes: Number(body.storageBytes ?? 64 * 1024 * 1024),
        diskReadBps: body.diskReadBps == null ? null : Number(body.diskReadBps),
        diskWriteBps: body.diskWriteBps == null ? null : Number(body.diskWriteBps),
        pidsLimit: Number(body.pidsLimit ?? 16),
        durationSec: Number(body.durationSec ?? 6),
        approvedStoragePaths: Array.isArray(body.approvedStoragePaths) && body.approvedStoragePaths.length
          ? body.approvedStoragePaths.map(String)
          : ['/var/lib/servix/compute'],
      });
    },

    'POST /v1/compute/diagnostics/terminate': async ({ body }) => {
      const allocationId = String(body.allocationId ?? '');
      const ok = await deps.executor.terminateExecution(allocationId, 'user');
      return { ok, allocationId };
    },
  };
}
