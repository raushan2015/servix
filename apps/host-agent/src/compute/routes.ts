import { randomUUID } from 'node:crypto';
import type {
  ComputeDiagnosticTemplate,
  ComputeExecutionRuntime,
  ComputeProtectionMode,
} from '@servix/types';
import { DockerWorkloadDriver } from './runtime/docker-driver.js';
import { ComputeArtifactStore } from './isolation/artifact-store.js';
import { allocationKey, isSafeStorageRoot } from './isolation/workspace.js';
import { STREAMED, type Routes } from '../http.js';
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
  const driver = () => {
    const runtime = deps.protection.registry.get('docker');
    if (!(runtime instanceof DockerWorkloadDriver)) throw new Error('Docker workload runtime unavailable');
    return runtime;
  };
  const artifacts = new ComputeArtifactStore();
  const approvedRoot = () => {
    const root = deps.protection.approvedStorageRoots().find(isSafeStorageRoot);
    if (!root) throw new Error('No approved compute storage root');
    return root;
  };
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
        maxStorageBytes: Number(body.maxStorageBytes ?? 0),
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
        allowImagePull: Boolean(body.allowImagePull),
        approvedRegistries: Array.isArray(body.approvedRegistries) ? body.approvedRegistries.map(String) : [],
        approvedImagePatterns: Array.isArray(body.approvedImagePatterns) ? body.approvedImagePatterns.map(String) : [],
        maxImageCacheBytes: body.maxImageCacheBytes == null ? undefined : Number(body.maxImageCacheBytes),
        maxConcurrentImagePulls: body.maxConcurrentImagePulls == null ? undefined : Number(body.maxConcurrentImagePulls),
        maxArtifactCacheBytes: body.maxArtifactCacheBytes == null ? undefined : Number(body.maxArtifactCacheBytes),
        maxPeerTransferBps: body.maxPeerTransferBps == null ? null : Number(body.maxPeerTransferBps),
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

    'POST /v1/compute/sharing/sync': async ({ body }) => {
      return deps.protection.syncSharingState({
        resourceSharingEnabled: Boolean(body.resourceSharingEnabled),
        configRevision: Number(body.configRevision ?? 1),
        reclaimActive: Boolean(body.reclaimActive),
      });
    },

    'POST /v1/compute/reconcile': async ({ body }) => {
      if (body.allocationIds !== undefined) {
        if (!Array.isArray(body.allocationIds)) throw new Error('Invalid reconciliation allocation IDs');
        deps.protection.registry.fence(body.allocationIds.map(allocationKey));
      }
      return deps.protection.reconcileOnStartup();
    },

    'POST /v1/compute/workloads/validate': async ({ body }) => {
      driver().validate(body.spec ?? body);
      return { ok: true };
    },
    'POST /v1/compute/workloads/prepare': async ({ body }) => driver().prepare(body.spec ?? body),
    'POST /v1/compute/workloads/start': async ({ body }) => driver().start(allocationKey(body.allocationId)),
    'GET /v1/compute/workloads/status': async ({ url }) => driver().getStatus(allocationKey(url.searchParams.get('allocationId'))),
    'GET /v1/compute/workloads/logs': async ({ url }) => driver().readLogs(allocationKey(url.searchParams.get('allocationId')), Number(url.searchParams.get('tail') ?? 200)),
    'POST /v1/compute/workloads/cancel': async ({ body }) => driver().cancel(allocationKey(body.allocationId)),
    'POST /v1/compute/workloads/terminate': async ({ body }) => {
      const id = allocationKey(body.allocationId);
      const diagnostic = deps.executor.listActive().some(h => h.allocationId === id);
      return diagnostic ? deps.executor.terminateExecution(id, 'user') : driver().terminate(id);
    },
    'POST /v1/compute/workloads/collect-results': async ({ body }) => driver().collectResults(allocationKey(body.allocationId), {
      includeContent: Boolean(body.includeContent),
      maxBytes: body.maxBytes == null ? undefined : Number(body.maxBytes),
    }),
    'POST /v1/compute/workloads/cleanup': async ({ body }) => driver().cleanup(allocationKey(body.allocationId)),
    'POST /v1/compute/workloads/renew-lease': async ({ body }) => driver().renewLease(
      allocationKey(body.allocationId),
      Number(body.leaseExpiresAt),
      body.leaseSeq == null ? undefined : Number(body.leaseSeq),
    ),
    'POST /v1/compute/workloads/reconcile': async () => deps.protection.reconcileOnStartup(),

    'GET /v1/compute/images/pulls': async () => ({ pulls: driver().imagePreparer.listStatuses() }),
    'POST /v1/compute/images/prepare': async ({ body }) => driver().imagePreparer.ensureImage(
      String(body.imageRef ?? ''),
      allocationKey(body.allocationId ?? `prep-${Date.now()}`),
    ),

    'GET /v1/compute/artifacts/status': async ({ url }) => artifacts.getStatus(
      approvedRoot(),
      url.searchParams.get('sha256') ?? '',
      url.searchParams.get('uploadId') ?? undefined,
    ),
    'PUT /v1/compute/artifacts/upload': async ({ req, url }) => artifacts.uploadStream({
      root: approvedRoot(),
      sha256: url.searchParams.get('sha256') ?? '',
      uploadId: url.searchParams.get('uploadId') ?? '',
      offset: Number(url.searchParams.get('offset') ?? 0),
      totalBytes: Number(url.searchParams.get('totalBytes') ?? 0),
      maxCacheBytes: deps.protection.maxArtifactCacheBytes(),
      maxUploadBytes: Number(url.searchParams.get('maxBytes') ?? deps.protection.maxArtifactCacheBytes()),
      req,
    }),
    'GET /v1/compute/artifacts/download': async ({ url, res }) => {
      await artifacts.streamDownload(
        approvedRoot(),
        url.searchParams.get('sha256') ?? '',
        Number(url.searchParams.get('offset') ?? 0),
        res,
      );
      return STREAMED;
    },
    'DELETE /v1/compute/artifacts/partial': async ({ url }) => {
      await artifacts.deletePartial(approvedRoot(), url.searchParams.get('uploadId') ?? '');
      return { ok: true };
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
      return deps.executor.terminateExecution(allocationKey(allocationId), 'user');
    },
  };
}
