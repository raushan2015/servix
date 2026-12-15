// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import type {
  ComputeDiagnosticTemplate,
  ComputeExecutionRuntime,
  ComputeProtectionMode,
} from '@servix/types';
import { DockerWorkloadDriver } from './runtime/docker-driver.js';
import { KvmWorkloadDriver } from './runtime/kvm-driver.js';
import { ComputeArtifactStore } from './isolation/artifact-store.js';
import { allocationKey, isSafeStorageRoot } from './isolation/workspace.js';
import { STREAMED, type Routes } from '../http.js';
import { detectComputeCapabilities } from './capabilities/detect.js';
import type { ComputeCgroupManager } from './cgroups/cgroup-manager.js';
import type { ComputeDiagnosticExecutor } from './diagnostics/executor.js';
import type { ComputeInventoryCollector } from './inventory/collect.js';
import type { ComputeProtectionEngine } from './protection/engine.js';
import { dockerCommandOk } from './runtime/docker-inspect.js';
import { dumpxml, fields, virsh, vmName } from '../vm/virsh.js';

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
  const kvmDriver = () => {
    const runtime = deps.protection.registry.get('kvm_libvirt');
    return runtime instanceof KvmWorkloadDriver ? runtime : null;
  };
  const runtimeForSpec = (spec: unknown) => {
    const r = (spec && typeof spec === 'object' && 'runtime' in spec) ? (spec as { runtime?: string }).runtime : 'docker';
    if (r === 'kvm_libvirt') {
      const k = kvmDriver();
      if (!k) throw new Error('KVM/libvirt workload runtime unavailable');
      return k;
    }
    return driver();
  };
  const runtimeForAllocation = (id: string) => {
    const k = kvmDriver();
    if (k && k.listActive().some((h) => h.allocationId === id)) return k;
    return driver();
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

    'POST /v1/compute/protection/latency': async () => deps.protection.reportLocalLatency(),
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
      const spec = body.spec ?? body;
      runtimeForSpec(spec).validate(spec);
      return { ok: true };
    },
    'POST /v1/compute/workloads/prepare': async ({ body }) => {
      const spec = body.spec ?? body;
      return runtimeForSpec(spec).prepare(spec);
    },
    'POST /v1/compute/workloads/start': async ({ body }) => {
      const id = allocationKey(body.allocationId);
      return runtimeForAllocation(id).start(id);
    },
    'GET /v1/compute/workloads/status': async ({ url }) => {
      const id = allocationKey(url.searchParams.get('allocationId'));
      return runtimeForAllocation(id).getStatus(id);
    },
    'GET /v1/compute/workloads/logs': async ({ url }) => {
      const id = allocationKey(url.searchParams.get('allocationId'));
      return runtimeForAllocation(id).readLogs(id, Number(url.searchParams.get('tail') ?? 200));
    },
    'POST /v1/compute/workloads/cancel': async ({ body }) => {
      const id = allocationKey(body.allocationId);
      return runtimeForAllocation(id).cancel(id);
    },
    'POST /v1/compute/workloads/terminate': async ({ body }) => {
      const id = allocationKey(body.allocationId);
      const diagnostic = deps.executor.listActive().some(h => h.allocationId === id);
      return diagnostic ? deps.executor.terminateExecution(id, 'user') : runtimeForAllocation(id).terminate(id);
    },
    'POST /v1/compute/workloads/collect-results': async ({ body }) => {
      const id = allocationKey(body.allocationId);
      return runtimeForAllocation(id).collectResults(id, {
        includeContent: Boolean(body.includeContent),
        maxBytes: body.maxBytes == null ? undefined : Number(body.maxBytes),
      });
    },
    'POST /v1/compute/workloads/cleanup': async ({ body }) => {
      const id = allocationKey(body.allocationId);
      return runtimeForAllocation(id).cleanup(id);
    },
    'POST /v1/compute/workloads/renew-lease': async ({ body }) => {
      const id = allocationKey(body.allocationId);
      const rt = runtimeForAllocation(id);
      if (rt instanceof KvmWorkloadDriver) {
        return rt.renewLease(id, Number(body.leaseExpiresAt), body.leaseSeq == null ? undefined : Number(body.leaseSeq));
      }
      return driver().renewLease(id, Number(body.leaseExpiresAt), body.leaseSeq == null ? undefined : Number(body.leaseSeq));
    },
    'POST /v1/compute/workloads/reconcile': async () => deps.protection.reconcileOnStartup(),

    'GET /v1/compute/images/pulls': async () => ({ pulls: driver().imagePreparer.listStatuses() }),
    'GET /v1/compute/images/inspect': async ({ url }) => {
      const ref = url.searchParams.get('image')?.trim();
      if (!ref || ref.length > 300 || !/^[a-z0-9][a-z0-9._:/@-]*$/i.test(ref)) {
        throw new Error('Invalid image reference');
      }
      const id = (await dockerCommandOk(['image', 'inspect', '--format', '{{.Id}}', ref])).trim();
      return { image: ref, digest: id };
    },
    'POST /v1/compute/images/prepare': async ({ body }) => driver().imagePreparer.ensureImage(
      String(body.imageRef ?? ''),
      allocationKey(body.allocationId ?? `prep-${Date.now()}`),
    ),

    'GET /v1/compute/artifacts/status': async ({ url }) => artifacts.getStatus(
      approvedRoot(),
      url.searchParams.get('sha256') ?? '',
      url.searchParams.get('uploadId') ?? undefined,
      url.searchParams.get('verify') === '1', url.searchParams.get('durable') === '1',
    ),
    'PUT /v1/compute/artifacts/upload': async ({ req, url }) => artifacts.uploadStream({
      root: approvedRoot(),
      sha256: url.searchParams.get('sha256') ?? '',
      durable: url.searchParams.get('durable') === '1',
      retainOutput: url.searchParams.get('retainOutput') === '1',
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
        res, url.searchParams.get('durable') === '1',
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

    'GET /v1/compute/migrations/inspect-container': async ({ url }) => {
      const containerId = url.searchParams.get('id')?.trim();
      if (!containerId || !/^[a-zA-Z0-9_.-]{1,128}$/.test(containerId)) throw new Error('Invalid container ID');
      const raw = await dockerCommandOk(['inspect', containerId]);
      const parsed = (JSON.parse(raw) as Array<{
        Id: string;
        Name: string;
        Config: { Image: string; Cmd: string[] | null; Labels?: Record<string, string> };
        State: { Status: string; Running: boolean };
        HostConfig: { Memory: number; NanoCpus: number; ReadonlyRootfs: boolean };
      }>)[0];
      if (!parsed) throw new Error('Container not found');
      const labelKeys = Object.keys(parsed.Config?.Labels ?? {});
      if (parsed.Name.includes('postgres') || parsed.Name.includes('redis') || labelKeys.some((k) => k.startsWith('servix.core'))) {
        throw new Error('Core infrastructure database/cache containers are excluded from migration');
      }
      return {
        id: parsed.Id,
        name: parsed.Name.replace(/^\//, ''),
        image: parsed.Config.Image,
        cmd: parsed.Config.Cmd ?? [],
        status: parsed.State.Status,
        running: parsed.State.Running,
        memoryBytes: parsed.HostConfig.Memory || 128 * 1024 * 1024,
        cpuMillicores: parsed.HostConfig.NanoCpus ? Math.round(parsed.HostConfig.NanoCpus / 1_000_000) : 500,
      };
    },

    'GET /v1/compute/migrations/inspect-vm': async ({ url }) => {
      const name = vmName(url.searchParams.get('name') ?? '');
      const [infoOut, xmlOut] = await Promise.all([virsh(['dominfo', name]), dumpxml(['dumpxml', name])]);
      const info = fields(infoOut);
      return {
        name,
        state: (info['State'] ?? 'unknown').toLowerCase(),
        vcpus: Number(info['CPU(s)'] ?? 1),
        maxMemoryKiB: Number((info['Max memory'] ?? '524288').replace(/[^0-9]/g, '')) || 524288,
        xml: xmlOut,
      };
    },

    'POST /v1/compute/migrations/checkpoint-container': async ({ body }) => {
      const caps = await detectComputeCapabilities();
      if (!caps.criuAvailable) {
        return { supported: false, reason: 'CRIU binary is not installed on host; checkpoint migration disabled' };
      }
      const containerId = String(body.id ?? '').trim();
      if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(containerId)) throw new Error('Invalid container ID');
      return { supported: true, containerId };
    },
  };
}
