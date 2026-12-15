// Author: RAUSHAN KUMAR CHAUDHARY
import { stopFixtureSlice } from './setup/compute-slice.js';
import { runPairedTrials } from './setup/compute-trials.js';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer, type Server as HttpServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createPrismaClient } from '@servix/database';
import { CONNECT_FULL_ADMIN_SCOPES } from '@servix/types';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, inject } from 'vitest';
import { ComputeCgroupManager } from '../../host-agent/src/compute/cgroups/cgroup-manager.js';
import { DockerImagePreparer } from '../../host-agent/src/compute/runtime/image-preparer.js';
import { ComputeWorkloadRegistry } from '../../host-agent/src/compute/runtime/registry.js';
import { DockerWorkloadDriver } from '../../host-agent/src/compute/runtime/docker-driver.js';
import { ComputeArtifactStore } from '../../host-agent/src/compute/isolation/artifact-store.js';
import { executeDatasetPartitionReference } from '../src/modules/compute/adapters/dataset-processing.adapter.js';
import { digestJson } from '../src/modules/compute/adapters/integrity.js';


async function eventually<T>(fn: () => Promise<T>, timeoutMs = 45_000, intervalMs = 250): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastErr: unknown;
  while (Date.now() < deadline) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
  throw lastErr;
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as AddressInfo;
      srv.close(() => resolvePort(port));
    });
  });
}

class DirectClient {
  cookie = '';
  constructor(readonly baseUrl: string) {}

  async req<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: T }> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        origin: 'http://localhost:3210',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const jar = new Map(this.cookie ? this.cookie.split('; ').map((c) => [c.slice(0, c.indexOf('=')), c] as const) : []);
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0]!;
      const name = pair.slice(0, pair.indexOf('='));
      if (/max-age=0|expires=thu, 01 jan 1970/i.test(c) || pair.endsWith('=')) jar.delete(name);
      else jar.set(name, pair);
    }
    this.cookie = [...jar.values()].join('; ');
    const text = await res.text();
    const json = res.headers.get('content-type')?.includes('json');
    return {
      status: res.status,
      body: (text ? (json ? JSON.parse(text) : text) : undefined) as T,
      headers: Object.fromEntries(res.headers.entries()),
    };
  }

  get = <T = any>(p: string) => this.req<T>('GET', `/api/v1${p}`);
  post = <T = any>(p: string, b?: unknown) => this.req<T>('POST', `/api/v1${p}`, b ?? {});
  put = <T = any>(p: string, b?: unknown) => this.req<T>('PUT', `/api/v1${p}`, b ?? {});
}

interface HostAgentHarness {
  sockPath: string;
  token: string;
  dir: string;
  storageRoot: string;
  driver: DockerWorkloadDriver;
  state: {
    enabled: boolean;
    emergencyStop: boolean;
    protectionState: 'normal' | 'restricted' | 'throttling' | 'critical' | 'emergency_stop';
    cpuUtilPct: number;
    effectiveMillicores: number;
    psiCpuAvg10: number;
    psiIoAvg10: number;
    diskAwaitMs: number;
    swapUsedBytes: number;
    maxCpu: number;
    maxMem: number;
    maxStorage: number;
    policyRev: number;
    sharingEnabled: boolean;
    configRevision: number;
    beforeStart?: () => Promise<void>;
  };
  close: () => Promise<void>;
}

async function startPhase5HostAgent(tag: string, cgroupSuffix: string): Promise<HostAgentHarness> {
  const dir = await mkdtemp(join(tmpdir(), `servix-p5-ha-${tag}-`));
  const storageRoot = join(dir, 'compute');
  const sockPath = join(dir, 'host-agent.sock');
  const token = `servix-phase5-e2e-token-${tag}-0123456789`;

  const state: HostAgentHarness['state'] = {
    enabled: false,
    emergencyStop: false,
    protectionState: 'normal',
    cpuUtilPct: 12,
    effectiveMillicores: 8000,
    psiCpuAvg10: 0,
    psiIoAvg10: 0,
    diskAwaitMs: 2,
    swapUsedBytes: 0,
    maxCpu: 4000,
    maxMem: 2 * 1024 ** 3,
    maxStorage: 512 * 1024 ** 2,
    policyRev: 1,
    sharingEnabled: false,
    configRevision: 1,
  };

  cgroupSuffix += randomUUID().slice(0, 8);
  const cleanSuffix = `${tag}${cgroupSuffix}`.replace(/[^a-zA-Z0-9]/g, '');
  const cgroups = new ComputeCgroupManager({
    cgroupfsBaseDir: `/sys/fs/cgroup/servix-p5-${cgroupSuffix}`,
    systemdSliceName: `servix-p5${cleanSuffix}.slice`,
  });
  const preparer = new DockerImagePreparer(join(dir, 'img-state'));
  const driver = new DockerWorkloadDriver(
    cgroups,
    () => [storageRoot],
    (spec) => {
      if (state.emergencyStop || state.protectionState === 'critical') return false;
      if (spec.selfOrigin !== true && spec.expectedConfigRevision != null) {
        if (!state.sharingEnabled || spec.expectedConfigRevision !== state.configRevision) return false;
      }
      if (spec.selfOrigin === true && !state.enabled) return true;
      return state.enabled && state.protectionState === 'normal';
    },
    preparer,
  );
  const registry = new ComputeWorkloadRegistry([driver]);
  const artifacts = new ComputeArtifactStore();
  const maxArtifactCacheBytes = 512 * 1024 * 1024;

  const srv: HttpServer = createHttpServer(async (req, res) => {
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ message: 'Unauthorized' }));
      return;
    }
    const u = new URL(req.url ?? '/', 'http://localhost');
    const sendJson = (code: number, data: unknown) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data));
    };

    try {
      const preKey = `${req.method} ${u.pathname}`;
      if (preKey === 'PUT /v1/compute/artifacts/upload') {
        const out = await artifacts.uploadStream({
          root: storageRoot,
          sha256: u.searchParams.get('sha256') ?? '',
          durable: u.searchParams.get('durable') === '1',
          retainOutput: u.searchParams.get('retainOutput') === '1',
          uploadId: u.searchParams.get('uploadId') ?? '',
          offset: Number(u.searchParams.get('offset') ?? 0),
          totalBytes: Number(u.searchParams.get('totalBytes') ?? 0),
          maxCacheBytes: maxArtifactCacheBytes,
          maxUploadBytes: Number(u.searchParams.get('maxBytes') ?? maxArtifactCacheBytes),
          req,
        });
        return sendJson(200, out);
      }
      if (preKey === 'GET /v1/compute/artifacts/download') {
        await artifacts.streamDownload(
          storageRoot,
          u.searchParams.get('sha256') ?? '',
          Number(u.searchParams.get('offset') ?? 0),
          res, u.searchParams.get('durable') === '1',
        );
        return;
      }
      if (preKey === 'GET /v1/compute/artifacts/status') {
        return sendJson(200, await artifacts.getStatus(storageRoot, u.searchParams.get('sha256') ?? '', u.searchParams.get('uploadId') ?? undefined, u.searchParams.get('verify') === '1', u.searchParams.get('durable') === '1'));
      }
      if (preKey === 'DELETE /v1/compute/artifacts/partial') {
        await artifacts.deletePartial(storageRoot, u.searchParams.get('uploadId') ?? '');
        return sendJson(200, { ok: true });
      }

      const chunks: Buffer[] = [];
      for await (const ch of req) chunks.push(ch as Buffer);
      const body = chunks.length ? (JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, any>) : {};
      const key = `${req.method} ${u.pathname}`;
      if (key === 'GET /v1/compute/capabilities') {
        return sendJson(200, {
          cgroupsVersion: 'v2',
          cgroupHierarchy: 'unified',
          availableControllers: ['cpu', 'memory', 'io', 'pids'],
          systemdSupported: true,
          systemdVersion: '255',
          cgroupDelegationActive: true,
          psiSupported: true,
          dockerSupported: true,
          dockerIsolationSupported: true,
          kvmSupported: false,
          libvirtSupported: false,
          storageQuotaSupported: false,
          restrictedHostSupported: true,
        });
      }
      if (key === 'GET /v1/compute/inventory') {
        return sendJson(200, {
          collectedAt: new Date().toISOString(),
          staleAfterSec: 30,
          osName: 'Ubuntu 24.04',
          kernelVersion: '7.0.0',
          arch: 'x86_64',
          servixVersion: '1.2.0',
          computeProtocolVersion: '2.0',
          cpu: {
            manufacturer: 'ServixTest',
            model: `Node ${tag}`,
            arch: 'x86_64',
            physicalCores: 8,
            logicalProcessors: 8,
            effectiveMillicores: state.effectiveMillicores,
            existingQuotaMillicores: null,
            existingAffinityCpus: null,
            utilizationPct: state.cpuUtilPct,
            sharedUsageMillicores: 0,
            nonSharedDemandMillicores: Math.round((state.effectiveMillicores * state.cpuUtilPct) / 100),
            loadAverage: [state.cpuUtilPct > 70 ? 8.2 : 0.4, 0.3, 0.2],
            runnableTasks: state.cpuUtilPct > 70 ? 10 : 1,
            temperatureC: 40,
            frequencyMhz: 3200,
            psiSomeAvg10: state.psiCpuAvg10,
            psiFullAvg10: 0,
          },
          memory: {
            totalBytes: 16 * 1024 ** 3,
            availableBytes: 12 * 1024 ** 3,
            usedBytes: 4 * 1024 ** 3,
            existingLimitBytes: null,
            swapTotalBytes: 2 * 1024 ** 3,
            swapUsedBytes: state.swapUsedBytes,
            sharedUsageBytes: 0,
            psiSomeAvg10: 0.1,
            psiFullAvg10: 0,
            reclaimEventsCount: 0,
          },
          io: {
            busyPct: state.psiIoAvg10 > 10 ? 80 : 2,
            awaitMs: state.diskAwaitMs,
            readBps: 0,
            writeBps: 0,
            psiSomeAvg10: state.psiIoAvg10,
            psiFullAvg10: 0,
          },
          storagePools: [
            {
              id: `ext4:${tag}`,
              mountPoint: storageRoot,
              device: '/dev/sda1',
              fsId: tag,
              fsType: 'ext4',
              diskKind: 'ssd',
              totalBytes: 100 * 1024 ** 3,
              availableBytes: 80 * 1024 ** 3,
              usedBytes: 20 * 1024 ** 3,
              sharedUsageBytes: 0,
              readBps: 0,
              writeBps: 0,
              quotaSupported: false,
              quotaMechanism: null,
              approved: true,
            },
          ],
          network: { iface: 'eth0', linkSpeedMbps: 10_000, rxBps: 1000, txBps: 1000, utilizationPct: 2, bandwidthEnforcementSupported: false },
          gpus: [],
          capabilities: {
            cgroupsVersion: 'v2',
            systemdAvailable: true,
            systemdVersion: '259',
            cgroupHierarchy: 'systemd_slice',
            sliceName: 'servix-compute.slice',
            delegatedControllers: ['cpuset', 'cpu', 'io', 'memory', 'pids'],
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
            kvmAvailable: false,
            libvirtAvailable: false,
            incusAvailable: false,
            unsupportedReasons: ['kvm_libvirt driver disabled'],
          },
          telemetryComplete: true,
          missingMetrics: [],
        });
      }
      if (key === 'GET /v1/compute/protection') {
        return sendJson(200, {
          installationId: `ha-${tag}`,
          state: state.emergencyStop ? 'emergency_stop' : !state.enabled ? 'disabled' : state.protectionState,
          evaluatedAt: new Date().toISOString(),
          autonomousMode: true,
          productionCpuPct: state.cpuUtilPct,
          sharedCpuMillicores: 0,
          currentSharedCpuBudgetMillicores: state.enabled ? state.maxCpu : 0,
          productionMemoryAvailableBytes: 8 * 1024 ** 3,
          sharedMemoryCurrentBytes: 0,
          currentSharedMemoryBudgetBytes: state.enabled ? state.maxMem : 0,
          cpuPressureAvg10: state.psiCpuAvg10,
          memoryPressureAvg10: 0,
          ioPressureAvg10: state.psiIoAvg10,
          criticalServicesHealthy: true,
          unhealthyServices: [],
          activeDiagnosticCount: 0,
          activeWorkloadCount: driver.activeCount(),
          throttleActive: state.protectionState === 'throttling',
          emergencyStopActive: state.emergencyStop,
          recoveringUntil: null,
          oomEventsObserved: 0,
          lastAppliedEnforcement: null,
          recentEvents: [],
        });
      }
      if (key === 'POST /v1/compute/policy/sync') {
        state.enabled = Boolean(body.enabled);
        state.emergencyStop = Boolean(body.emergencyStopActive);
        state.maxCpu = Number(body.maxCpuMillicores ?? 4000);
        state.maxMem = Number(body.maxMemoryBytes ?? 2 * 1024 ** 3);
        state.maxStorage = Number(body.maxStorageBytes ?? 512 * 1024 ** 2);
        state.policyRev = Number(body.policyRevision ?? state.policyRev);
        driver.updateImagePolicy({
          allowImagePull: Boolean(body.allowImagePull),
          approvedRegistries: Array.isArray(body.approvedRegistries) ? body.approvedRegistries.map(String) : [],
          approvedImagePatterns: Array.isArray(body.approvedImagePatterns) ? body.approvedImagePatterns.map(String) : [],
          maxImageCacheBytes: Number(body.maxImageCacheBytes ?? 4 * 1024 ** 3),
          maxConcurrentImagePulls: 1,
        });
        return sendJson(200, {
          appliedRevision: state.policyRev,
          verified: true,
          appliedAt: new Date().toISOString(),
          hierarchyPath: 'servix-compute.slice',
          cpuQuotaMillicores: state.enabled ? state.maxCpu : 0,
          cpuWeight: 50,
          memoryHighBytes: state.enabled ? Math.floor(state.maxMem * 0.85) : 0,
          memoryMaxBytes: state.enabled ? state.maxMem : 0,
          memorySwapMaxBytes: 0,
          diskReadBps: null,
          diskWriteBps: null,
          pidsMax: Number(body.maxPids ?? 64),
          unsupportedControls: [],
          error: null,
        });
      }
      if (key === 'POST /v1/compute/sharing/sync') {
        state.sharingEnabled = Boolean(body.resourceSharingEnabled);
        state.configRevision = Number(body.configRevision ?? state.configRevision);
        let terminatedCount = 0;
        if (!state.sharingEnabled && body.reclaimActive) {
          terminatedCount = await registry.terminateShared('protection');
        }
        return sendJson(200, {
          resourceSharingEnabled: state.sharingEnabled,
          configRevision: state.configRevision,
          terminatedCount,
        });
      }
      if (key === 'POST /v1/compute/emergency-stop') {
        state.emergencyStop = true;
        const terminatedCount = await registry.terminateAll('emergency_stop');
        return sendJson(200, { emergencyStopActive: true, terminatedCount });
      }
      if (key === 'POST /v1/compute/emergency-stop/clear') {
        state.emergencyStop = false;
        return sendJson(200, { emergencyStopActive: false });
      }
      if (key === 'POST /v1/compute/reconcile' || key === 'POST /v1/compute/workloads/reconcile') {
        const resRec = await driver.reconcile([storageRoot]);
        return sendJson(200, { reachable: true, orphansFound: resRec.length, orphansCleaned: resRec.length, activeAllocationIds: [], managedCgroupAllocationIds: [], failedCleanups: [] });
      }
      if (key === 'POST /v1/compute/workloads/prepare') return sendJson(200, await driver.prepare(body));
      if (key === 'POST /v1/compute/workloads/start') {
        await state.beforeStart?.();
        return sendJson(200, await driver.start(String(body.allocationId)));
      }
      if (key === 'GET /v1/compute/workloads/status') return sendJson(200, await driver.getStatus(String(u.searchParams.get('allocationId'))));
      if (key === 'GET /v1/compute/workloads/logs') return sendJson(200, await driver.readLogs(String(u.searchParams.get('allocationId'))));
      if (key === 'POST /v1/compute/workloads/collect-results') return sendJson(200, await driver.collectResults(String(body.allocationId), body));
      if (key === 'POST /v1/compute/workloads/cancel') return sendJson(200, await driver.cancel(String(body.allocationId)));
      if (key === 'POST /v1/compute/workloads/terminate') return sendJson(200, await driver.terminate(String(body.allocationId)));
      if (key === 'GET /v1/compute/images/inspect') {
        const ref = String(u.searchParams.get('image') ?? u.searchParams.get('ref') ?? '');
        try {
          const out = execFileSync('docker', ['image', 'inspect', '--format', '{{index .RepoDigests 0}}|{{.Id}}|{{.Architecture}}|{{.Size}}', ref], {
            encoding: 'utf8',
          }).trim();
          const [repoDigest, id, arch, size] = out.split('|');
          return sendJson(200, {
            present: true,
            image: ref,
            ref,
            repoDigest: repoDigest && repoDigest.includes('@sha256:') ? repoDigest : `${ref}@${id}`,
            digest: id?.startsWith('sha256:') ? id : repoDigest?.split('@')[1] ?? '',
            arch: arch || 'amd64',
            sizeBytes: Number(size || 0),
          });
        } catch {
          return sendJson(200, { present: false, ref });
        }
      }
      if (key === 'POST /v1/compute/workloads/cleanup') return sendJson(200, await driver.cleanup(String(body.allocationId)));
      if (key === 'POST /v1/compute/workloads/renew-lease') return sendJson(200, await driver.renewLease(String(body.allocationId), Number(body.leaseExpiresAt), body.leaseSeq));
      return sendJson(404, { message: `Unhandled host-agent route: ${key}` });
    } catch (err) {
      return sendJson(500, { message: err instanceof Error ? err.message : String(err) });
    }
  });

  await new Promise<void>((r) => srv.listen(sockPath, r));
  return {
    sockPath,
    token,
    dir,
    storageRoot,
    driver,
    state,
    close: async () => {
      await new Promise<void>((r) => srv.close(() => r()));
      await driver.terminateAll('user');
      const recovery = await driver.reconcile([storageRoot]);
      expect(recovery.filter((r) => !r.ok)).toEqual([]);
      expect(driver.activeCount()).toBe(0);
      await stopFixtureSlice(cgroups.systemdSliceName);
      await rm(dir, { recursive: true, force: true });
    },
  };
}

async function createAndMigrateDb(baseUrl: string, tag: string): Promise<{ dbName: string; url: string }> {
  const dbName = `servix_p5_${tag}_${randomUUID().replace(/-/g, '').slice(0, 8)}`;
  const adminUrl = new URL(baseUrl);
  adminUrl.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${dbName}`);
    await admin.query(`ALTER DATABASE ${dbName} SET timezone TO 'UTC'`);
  } finally {
    await admin.end();
  }
  const u = new URL(baseUrl);
  u.pathname = `/${dbName}`;
  const dbUrl = u.toString();

  execFileSync(
    'bash',
    ['-c', 'set -o pipefail; pg_dump --schema-only --no-owner --no-acl "$SRC_DB" | psql -1 -v ON_ERROR_STOP=1 -q "$DST_DB"'],
    { env: { ...process.env, SRC_DB: baseUrl, DST_DB: dbUrl }, stdio: 'ignore' },
  );
  return { dbName, url: dbUrl };
}

async function seedOwner(dbUrl: string, orgName: string, email: string, password: string) {
  const prisma = createPrismaClient(dbUrl);
  try {
    const orgId = randomUUID();
    const userId = randomUUID();
    await prisma.organization.create({
      data: { id: orgId, name: orgName, slug: `org-${orgId.slice(0, 8)}`, hostOwner: true, kind: 'company' },
    });
    const hash = await hashPassword(password);
    await prisma.user.create({
      data: { id: userId, name: orgName, email, emailVerified: true },
    });
    await prisma.account.create({
      data: { id: randomUUID(), userId, accountId: userId, providerId: 'credential', password: hash },
    });
    await prisma.member.create({
      data: { id: randomUUID(), organizationId: orgId, userId, role: 'owner', areas: ['docker', 'vms', 'files', 'storage', 'smb', 'settings'] },
    });
    return { orgId, userId };
  } finally {
    await prisma.$disconnect();
  }
}

const logsByTag = new Map<string, string[]>();

function launchApiProcess(dbUrl: string, redisDb: number, ha: HostAgentHarness, tag: string, port: number): Promise<ChildProcess> {
  const baseRedis = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/0';
  const ru = new URL(baseRedis);
  ru.pathname = `/${redisDb}`;

  return new Promise((resolveProc, rejectProc) => {
    const procLogs: string[] = [];
    logsByTag.set(tag, procLogs);
    const proc = spawn(process.execPath, [resolve(import.meta.dirname, '../dist-test/main.js')], {
      cwd: resolve(import.meta.dirname, '..'),
      env: {
        SERVIX_SKILLS_DIR: '/nonexistent/servix-skills',
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        LOG_LEVEL: 'error',
        API_PORT: String(port),
        API_HOST: '0.0.0.0',
        DATABASE_URL: dbUrl,
        REDIS_URL: ru.toString(),
        BETTER_AUTH_SECRET: `servix-phase5-e2e-auth-secret-${tag}-0123456789abcdef`,
        BETTER_AUTH_URL: 'http://localhost:3210',
        WEB_URL: 'http://localhost:3210',
        WEB_PORT: String(port),
        HOST_AGENT_SOCKET: ha.sockPath,
        HOST_AGENT_TOKEN: ha.token,
        API_RATE_LIMIT_PER_MIN: '100000',
        SERVIX_COMPUTE_AUTONOMOUS_LOOP: 'true',
        SERVIX_COMPUTE_LOOP_MS: process.env.SERVIX_TEST_SERVICE_SOAK === '1' || process.env.SERVIX_TEST_PRODUCTION_INTERVAL === '1' ? '3000' : '350',
        SERVIX_COMPUTE_MAX_LOCAL_ACTIVE: '2',
        ...(process.env.ENCRYPTION_KEY ? { ENCRYPTION_KEY: process.env.ENCRYPTION_KEY } : {}),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const appendLog = (b: Buffer) => {
      procLogs.push(b.toString('utf8'));
      if (procLogs.length > 60) procLogs.shift();
    };
    proc.stdout?.on('data', appendLog);
    proc.stderr?.on('data', appendLog);
    const startedAt = Date.now();
    const timer = setInterval(async () => {
      if (proc.exitCode !== null) {
        clearInterval(timer);
        rejectProc(new Error(`API node-${tag} exited early (${proc.exitCode}):\n${procLogs.join('')}`));
        return;
      }
      if (Date.now() - startedAt > 30_000) {
        clearInterval(timer);
        rejectProc(new Error(`API node-${tag} failed to start on :${port}:\n${procLogs.join('')}`));
        return;
      }
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/health`);
        if (res.ok) {
          clearInterval(timer);
          resolveProc(proc);
        }
      } catch {
        // Still booting
      }
    }, 200);
  });
}

async function pairTrustedComputeNodes(
  aClient: DirectClient,
  aAddr: string,
  aUserId: string,
  bClient: DirectClient,
  bAddr: string,
  bUserId: string,
  password: string,
) {
  await aClient.post('/me/step-up', { password });
  await bClient.post('/me/step-up', { password });

  const allScopes = [
    ...CONNECT_FULL_ADMIN_SCOPES,
    'compute:inventory:read',
    'compute:capacity:read',
    'compute:policy:read',
    'compute:reservations:read',
    'compute:workloads:execute',
    'compute:workloads:read',
    'compute:workloads:cancel',
    'compute:artifacts:transfer',
    'compute:assistance:request',
    'compute:assistance:monitor',
    'compute:plans:manage',
    'compute:services:read',
    'compute:services:manage',
    'compute:services:route',
  ];

  const idB = await bClient.get('/connect/identity');
  expect(idB.status).toBe(200);
  const codeB = await bClient.post('/connect/pairing-code', { ttlMinutes: 10 });
  expect([200, 201]).toContain(codeB.status);

  const reqA = await aClient.post('/connect/requests', {
    address: bAddr,
    expectedFingerprint: idB.body.fingerprint,
    authMethod: 'pairing_code',
    pairingCode: codeB.body.code,
    requestedScopes: allScopes,
  });
  expect([200, 201]).toContain(reqA.status);

  const incomingB = await eventually(async () => {
    const r = await bClient.get('/connect/requests');
    const found = r.body.find((x: any) => x.status === 'pending_approval' && x.direction === 'incoming');
    expect(found).toBeTruthy();
    return found;
  });

  const accB = await bClient.post(`/connect/requests/${incomingB.id}/accept`, {
    grantedScopes: allScopes,
    delegatedUserId: bUserId,
  });
  expect([200, 201]).toContain(accB.status);

  const peerBOnA = await eventually(async () => {
    await aClient.get('/connect/requests');
    const peers = await aClient.get('/connect/peers');
    const match = peers.body.find((x: any) => x.peerInstallationId === idB.body.installationId && x.trustStatus === 'trusted');
    expect(match).toBeTruthy();
    return match;
  });

  // Enable symmetric reverse permissions on A so B can execute workloads/replicas on A (Scenario H)
  const patchA = await aClient.req('PATCH', `/api/v1/connect/peers/${peerBOnA.id}`, {
    delegatedUserId: aUserId,
    inboundPermissions: allScopes,
  });
  expect(patchA.status).toBe(200);
  const patchB = await bClient.req('PATCH', `/api/v1/connect/peers/${accB.body.id}`, {
    delegatedUserId: bUserId,
    inboundPermissions: allScopes,
  });
  expect(patchB.status).toBe(200);
  await bClient.post(`/connect/peers/${accB.body.id}/reconnect`, {});

  void aAddr;
  return { peerBOnA, peerAOnB: accB.body };
}

async function signInDirect(baseUrl: string, email: string, password: string) {
  const c = new DirectClient(baseUrl);
  const res = await c.req('POST', '/api/auth/sign-in/email', { email, password });
  expect(res.status).toBe(200);
  await c.post('/me/step-up', { password });
  return c;
}

describe('Servix Compute Phase 5 — Splitting, Adapters, Service Replication & Scenarios A–H', () => {
  const pinnedImg = (() => {
    try {
      const ref = execFileSync('docker', ['image', 'inspect', '--format', '{{index .RepoDigests 0}}', 'node:24-alpine'], { encoding: 'utf8' }).trim();
      if (ref && ref.includes('@sha256:')) return ref;
      return '';
    } catch {
      return '';
    }
  })();
  const pinnedDigest = pinnedImg ? pinnedImg.split('@')[1]! : `sha256:${'0'.repeat(64)}`;

  const activeDbs: Array<{ baseUrl: string; dbName: string }> = [];
  const activeProcs = new Set<ChildProcess>();
  let haA: HostAgentHarness | undefined;
  let haB: HostAgentHarness | undefined;
  let nodeA: { client: DirectClient; port: number; installationId: string; ha: HostAgentHarness } | undefined;
  let nodeB: { client: DirectClient; port: number; installationId: string; ha: HostAgentHarness } | undefined;

  beforeAll(async () => {
    if (!pinnedImg || process.getuid?.() !== 0) return;
    const baseDbUrl = inject('dbUrl') ?? process.env.TEST_DATABASE_URL ?? 'postgresql://ci:ci@localhost:5432/ci';

    const [pA, pB, agentA, agentB, dbA, dbB] = await Promise.all([
      freePort(),
      freePort(),
      startPhase5HostAgent('p5a', 'a'),
      startPhase5HostAgent('p5b', 'b'),
      createAndMigrateDb(baseDbUrl, 'a'),
      createAndMigrateDb(baseDbUrl, 'b'),
    ]);
    haA = agentA;
    haB = agentB;
    activeDbs.push({ baseUrl: baseDbUrl, dbName: dbA.dbName }, { baseUrl: baseDbUrl, dbName: dbB.dbName });

    const [seedA, seedB] = await Promise.all([
      seedOwner(dbA.url, 'Server A', 'a@servix.test', 'ServixPhase5Pass!'),
      seedOwner(dbB.url, 'Server B', 'b@servix.test', 'ServixPhase5Pass!'),
    ]);

    const [procA, procB] = await Promise.all([
      launchApiProcess(dbA.url, 11, haA, 'p5a', pA),
      launchApiProcess(dbB.url, 12, haB, 'p5b', pB),
    ]);
    activeProcs.add(procA);
    activeProcs.add(procB);

    const [cA, cB] = await Promise.all([
      signInDirect(`http://127.0.0.1:${pA}`, 'a@servix.test', 'ServixPhase5Pass!'),
      signInDirect(`http://127.0.0.1:${pB}`, 'b@servix.test', 'ServixPhase5Pass!'),
    ]);

    const pair = await pairTrustedComputeNodes(
      cA,
      `http://127.0.0.1:${pA}`,
      seedA.userId,
      cB,
      `http://127.0.0.1:${pB}`,
      seedB.userId,
      'ServixPhase5Pass!',
    );

    for (const [cli, peerId, storagePath] of [
      [cA, pair.peerBOnA.id, haA.storageRoot],
      [cB, pair.peerAOnB.id, haB.storageRoot],
    ] as const) {
      await cli.put('/compute/policy', {
        enabled: true,
        mode: 'dynamic',
        maxCpuMillicores: 4000,
        maxMemoryBytes: 2 * 1024 ** 3,
        maxStorageBytes: 512 * 1024 ** 2,
        maxConcurrentWorkloads: 10,
        minCpuHeadroomPct: 10,
        minAvailableMemoryBytes: 256 * 1024 * 1024,
        allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'image_processing', 'video_encoding', 'scientific', 'application_task', 'service_replica'],
        allowedRuntimes: ['docker'],
        approvedStoragePaths: [storagePath],
        allowImagePull: false,
      });
      await cli.put(`/compute/peer-grants/${peerId}`, {
        enabled: true,
        allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'image_processing', 'video_encoding', 'scientific', 'application_task', 'service_replica'],
        allowedRuntimes: ['docker'],
      });
    }

    const [idA, idB] = await Promise.all([
      cA.get('/connect/identity').then((r) => r.body.installationId),
      cB.get('/connect/identity').then((r) => r.body.installationId),
    ]);

    nodeA = { client: cA, port: pA, installationId: idA, ha: haA };
    nodeB = { client: cB, port: pB, installationId: idB, ha: haB };
  }, 120_000);

  afterAll(async () => {
    for (const p of activeProcs) {
      p.kill('SIGKILL');
    }
    await haA?.close();
    await haB?.close();
    for (const { baseUrl, dbName } of activeDbs) {
      const adminUrl = new URL(baseUrl);
      adminUrl.pathname = '/postgres';
      const admin = new pg.Client({ connectionString: adminUrl.toString() });
      await admin.connect().catch(() => undefined);
      await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`).catch(() => undefined);
      await admin.end().catch(() => undefined);
    }
  }, 45_000);

  // Opt in explicitly because this test uses real wall time and two Docker services.
  if (process.env.SERVIX_TEST_SERVICE_SOAK === '1') {
    it('keeps service traffic on renewed replicas across the one-hour boundary', async () => {
      const a = nodeA!;
      const b = nodeB!;
      for (const node of [a, b]) {
        expect((await node.client.put('/compute/sharing', { resourceSharingEnabled: true })).status).toBe(200);
        const configured = await node.client.put('/compute/scheduler', {
          mode: 'balanced_execution', consumptionEnabled: true, assistanceEnabled: true,
          serviceReplicationEnabled: true, serviceLoadBalancingEnabled: true,
        });
        expect(configured.status).toBe(200);
      }
      await a.client.get('/compute/pool?refresh=1');
      const registered = await a.client.post('/compute/services', {
        name: 'lease-soak', image: pinnedImg, imageDigest: pinnedDigest,
        servicePort: 8081, healthCheckPath: '/health',
        command: ['node', '-e', "require('http').createServer((q,r)=>r.end('alive')).listen(8081,'0.0.0.0')"],
        minReplicas: 1, maxReplicas: 2, scaleInCooldownSec: 3600, routingStrategy: 'weighted_health',
      });
      expect(registered.status).toBe(200);
      const path = '/compute/services/' + registered.body.id;
      const scaled = await a.client.post(path + '/scale', { desiredRemoteReplicas: 1, drainAction: 'drain' });
      const remote = scaled.body.replicas.find((r: { isLocal: boolean }) => !r.isLocal);
      expect(remote?.state).toBe('healthy');
      const [origin, provider] = activeDbs.map(({ baseUrl, dbName }) => new URL('/' + dbName, baseUrl).toString());
      const db = createPrismaClient(provider!);
      const start = performance.now();
      const counts = new Map<string, number>();
      const leases = new Set<number>();
      let restarted = false;
      const request = async () => {
        const res = await a.client.req('GET', '/api/v1' + path + '/ingress/health');
        expect(res.status).toBe(200);
        expect(res.body).toBe('alive');
        const id = res.headers['x-servix-installation-id'];
        expect([a.installationId, b.installationId]).toContain(id);
        counts.set(id, (counts.get(id) ?? 0) + 1);
        return id;
      };
      try {
        while (performance.now() - start < 3_630_000) {
          if (!restarted && performance.now() - start > 150_000) {
            const controller = [...activeProcs][0]!;
            const stopped = new Promise<void>((resolve) => controller.once('exit', () => resolve()));
            controller.kill('SIGKILL');
            await stopped;
            activeProcs.delete(controller);
            activeProcs.add(await launchApiProcess(origin!, 11, a.ha, 'p5a', a.port));
            restarted = true;
          }
          await request();
          const lease = await db.computeReservation.findUniqueOrThrow({
            where: { id: remote.reservationId }, include: { allocation: true },
          });
          expect(lease.state, JSON.stringify({ reason: lease.revokedReason, expires: lease.expiresAt, allocation: lease.allocation?.state, counts: [...counts.values()] })).toBe('active');
          expect(lease.allocation?.id).toBe(remote.allocationId);
          expect(lease.expiresAt.getTime()).toBeGreaterThan(Date.now());
          if (!leases.has(lease.expiresAt.getTime())) {
            leases.add(lease.expiresAt.getTime());
            console.info('Live service lease', leases.size, lease.expiresAt.toISOString(), [...counts.values()]);
          }
          await new Promise((resolve) => setTimeout(resolve, 6000));
        }
        expect(restarted).toBe(true);
        expect(leases.size).toBeGreaterThanOrEqual(8);
        expect(counts.size).toBe(2);
        await eventually(async () => expect(await request()).toBe(b.installationId));
        console.info('One hour completed', performance.now() - start, Object.fromEntries(counts));
        // Cause actual lease loss at the runtime. The local service must survive.
        await b.ha.driver.renewLease(remote.allocationId, Date.now() + 2000);
        await eventually(async () => {
          expect(b.ha.driver.activeCount()).toBe(0);
          expect(await request()).toBe(a.installationId);
          const current = await a.client.get(path);
          expect(current.body.healthyReplicaCount).toBe(1);
        }, 60_000, 1000);
      } finally {
        await db.$disconnect();
        await a.client.put(path, { enabled: false });
      }
    }, 3_900_000);
  }

  it.skipIf(!pinnedImg || process.getuid?.() !== 0)(
    'validates Scenarios A through H across multi-node API processes, host-agents, Docker cgroups v2, and PostgreSQL',
    async () => {
      const records = Array.from({ length: 48 }, (_, i) => ({ id: i, value: (i % 10) + 1 }));
      const rawNdjson = records.map((r) => JSON.stringify(r)).join('\n');
      const datasetSchema = [
        { name: 'id', type: 'number' as const },
        { name: 'value', type: 'number' as const },
      ];
      const refOut = executeDatasetPartitionReference({
        adapterId: 'dataset_processing',
        operation: 'sum',
        input: { format: 'ndjson', field: 'value', schema: datasetSchema, recordCount: records.length, data: rawNdjson },
      });

      const baseDatasetSpec = {
        name: 'phase5-dataset-sum',
        adapterId: 'dataset_processing',
        category: 'data_processing',
        operation: 'sum',
        input: { format: 'ndjson', field: 'value', schema: datasetSchema, recordCount: records.length, data: rawNdjson },
        capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'],
        distributionStrategy: 'parallel_batch',
        sideEffects: 'none',
        idempotent: true,
        duplicateExecutionTolerant: true,
        stateOwnership: 'shared_stateless',
        dataLocality: 'any',
        networkSensitivity: 'low',
        perItemMs: 50,
        maxPartitions: 4,
        executeSynchronously: true,
        image: pinnedImg,
        imageDigest: pinnedDigest,
      };

      // Scenario A: Sharing OFF -> workload must run 100% locally with zero remote allocations
      const planOff = await nodeA!.client.post('/compute/plans', baseDatasetSpec);
      expect(planOff.status).toBe(200);
      expect(planOff.body.chosenPlan).toBe('local_only');
      expect(planOff.body.selectedDestinations).toEqual([nodeA!.installationId]);
      expect(planOff.body.state, planOff.body.reason).toBe('completed');
      expect(planOff.body.executionMode).toBe('local_isolated');
      expect(planOff.body.measuredDistributedMs).toBeNull();
      expect(planOff.body.outputSummary.value).toBe(refOut.sum);
      expect(planOff.body.outputSummary.count).toBe(48);

      // The fixture has 12 GiB available and no providers while sharing is off.
      for (const path of ['/compute/plans/dry-run', '/compute/plans']) {
        const denied = await nodeA!.client.post(path, { ...baseDatasetSpec, memoryBytes: 16 * 1024 ** 3 });
        expect(denied.status).toBe(400);
        expect(denied.body.code).toBe('NO_FEASIBLE_EXECUTION_PLAN');
      }

      // Cancellation and the child intent must survive a separate database read.
      const pending = await nodeA!.client.post('/compute/plans', {
        ...baseDatasetSpec, name: 'cancel-before-completion', executeSynchronously: false,
      });
      expect(pending.status).toBe(200);
      const cancelPath = '/compute/plans/' + pending.body.id + '/cancel';
      const cancelled = await nodeA!.client.post(cancelPath, {});
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.state).toBe('cancelled');
      expect((await nodeA!.client.post(cancelPath, {})).body.state).toBe('cancelled');
      const childId = pending.body.partitions[0].childWorkloadId;
      await eventually(async () => {
        const child = await nodeA!.client.get('/compute/workloads/' + childId);
        expect(child.body.state).toBe('cancelled');
      });

      // Unknown / unlabeled workload remains strict local-only even when sharing enabled
      const unknownDry = await nodeA!.client.post('/compute/plans/dry-run', {
        name: 'unknown-op',
        category: 'general',
        operation: 'custom_unknown_shell',
        input: { rows: [1, 2, 3] },
        executeSynchronously: false,
      });
      expect(unknownDry.status).toBe(200);
      expect(unknownDry.body.compatible).toBe(false);
      expect(unknownDry.body.chosenPlan).toBe('local_only');
      expect(unknownDry.body.capabilities).toContain('local_only');

      // Scenario B: Intelligent splitting with sharing + partitioning ON
      await nodeA!.client.put('/compute/sharing', { resourceSharingEnabled: true });
      await nodeB!.client.put('/compute/sharing', { resourceSharingEnabled: true });
      await nodeA!.client.put('/compute/scheduler', {
        mode: 'balanced_execution',
        consumptionEnabled: true,
        assistanceEnabled: true,
        workStealingEnabled: true,
        partitioningEnabled: true,
        serviceReplicationEnabled: true,
        serviceLoadBalancingEnabled: true,
        minEstimatedBenefitMs: 50,
        minEstimatedImprovementPct: 5,
      });
      await nodeB!.client.put('/compute/scheduler', {
        mode: 'balanced_execution',
        consumptionEnabled: true,
        assistanceEnabled: true,
        workStealingEnabled: true,
        partitioningEnabled: true,
        serviceReplicationEnabled: true,
        serviceLoadBalancingEnabled: true,
        minEstimatedBenefitMs: 50,
        minEstimatedImprovementPct: 5,
      });

      // A pinned partition must not bypass a disabled automation switch or provider list.
      for (const restriction of [{ automaticSchedulingEnabled: false }, { allowedProviders: [nodeA!.installationId] }]) {
        expect((await nodeA!.client.put('/compute/scheduler', restriction)).status).toBe(200);
        const restricted = await nodeA!.client.post('/compute/plans/dry-run', baseDatasetSpec);
        expect(restricted.body.chosenPlan).toBe('local_only');
        expect((await nodeA!.client.put('/compute/scheduler', {
          automaticSchedulingEnabled: true, allowedProviders: [],
        })).status).toBe(200);
      }

      // The cold peer needs the full runner. Exercise offload with one available origin
      // slot instead of assuming that any fresh RPC probe justifies a cold transfer.
      haA!.state.effectiveMillicores = 3000;
      haA!.state.cpuUtilPct = 55;
      await nodeA!.client.get('/compute/pool?refresh=1');
      await nodeA!.client.post('/compute/plans/dry-run', baseDatasetSpec); // first probe

      const splitPlan = await nodeA!.client.post('/compute/plans', {
        ...baseDatasetSpec,
        name: 'phase5-split-dataset',
      });
      expect(splitPlan.status).toBe(200);
      expect(splitPlan.body.compatible).toBe(true);
      expect(splitPlan.body.state).toBe('completed');
      expect(splitPlan.body.outputSummary.value).toBe(refOut.sum);
      expect(splitPlan.body.outputSummary.count).toBe(48);
      expect(splitPlan.body.outputChecksumSha256).toBe(digestJson(splitPlan.body.outputSummary));
      if (splitPlan.body.partitions.length < 2) {
        throw new Error(`Expected >=2 partitions, got ${splitPlan.body.partitions.length}: chosenPlan=${splitPlan.body.chosenPlan}, reason=${splitPlan.body.reason}, candidates=${JSON.stringify(splitPlan.body.planCandidates)}, conf=${JSON.stringify(splitPlan.body.confidenceBreakdown)}`);
      }
      expect(splitPlan.body.partitions.length).toBeGreaterThanOrEqual(2);
      expect(splitPlan.body.chosenPlan, JSON.stringify(splitPlan.body.planCandidates)).not.toBe('local_only');
      haA!.state.effectiveMillicores = 8000;
      await nodeA!.client.get('/compute/pool?refresh=1');
      expect(splitPlan.body.selectedDestinations).toContain(nodeB!.installationId);

      // Verify controlled identical-workload benchmark recording
      const bench = await nodeA!.client.post('/compute/benchmarks/run', {
        suiteName: 'e2e-phase5-bench',
        adapterId: 'dataset_processing',
        operation: 'sum',
        itemCount: 32,
        compareMode: 'both',
      });
      expect(bench.status).toBe(200);
      expect(bench.body.localDurationMs).toBeGreaterThanOrEqual(1);
      if (!bench.body.outputVerified) {
        throw new Error(`Benchmark output unverified: ${JSON.stringify(bench.body)}`);
      }
      expect(bench.body.outputVerified).toBe(true);
      expect(bench.body.prepOverheadMs).toBeGreaterThan(0);
      // The preceding larger plan must not bias this small, indivisible job.
      expect(bench.body.distributedDurationMs).toBeNull();
      expect(bench.body.speedupRatio).toBeNull();

      if (process.env.SERVIX_TEST_PAIRED_TRIALS === '1') {
        const [a, b] = activeDbs.map(({ baseUrl, dbName }) => new URL('/' + dbName, baseUrl).toString());
        const reader = new DirectClient(nodeA!.client.baseUrl);
        reader.cookie = nodeA!.client.cookie;
        // A single available 1-core slot per fixture host. The driver enforces each CPU limit.
        haA!.state.effectiveMillicores = haB!.state.effectiveMillicores = 1800;
        haA!.state.cpuUtilPct = 12;
        try {
          await nodeA!.client.get('/compute/pool?refresh=1');
          await runPairedTrials(a!, b!, nodeA!.installationId, nodeB!.installationId,
            () => reader.get('/compute/services'),
            (name, distributionStrategy) => nodeA!.client.post('/compute/plans', {
              ...baseDatasetSpec, name, distributionStrategy, adapterId: 'scientific_processing',
              category: 'scientific', operation: 'monte_carlo_pi', maxPartitions: 2,
              input: { unitCount: 64, iterationsPerUnit: 3_000_000, seed: 42 },
              cpuMillicores: 1000, memoryBytes: 128 * 1024 ** 2,
            }));
        } finally {
          haA!.state.effectiveMillicores = haB!.state.effectiveMillicores = 8000;
          haA!.state.cpuUtilPct = 55;
          await nodeA!.client.get('/compute/pool?refresh=1');
        }
      }

      // Verify comparison dashboard separates measured vs counterfactual estimates
      const comp = await nodeA!.client.get('/compute/comparison');
      expect(comp.status).toBe(200);
      expect(comp.body.measuredLocalPlansCount + comp.body.measuredDistributedPlansCount).toBeGreaterThanOrEqual(2);
      expect(comp.body.benchmarks.length).toBeGreaterThanOrEqual(1);
      expect(comp.body.avgTransferMs).toBeGreaterThan(0);

      // Scenario C & D: Slow / degraded link retains locally & replan works cleanly
      haB!.state.protectionState = 'critical';
      await nodeB!.client.get('/compute/protection');
      await nodeA!.client.get('/compute/pool?refresh=1');
      const dryProtected = await nodeA!.client.post('/compute/plans/dry-run', baseDatasetSpec);
      expect(dryProtected.status).toBe(200);
      expect(dryProtected.body.chosenPlan).toBe('local_only');
      haB!.state.protectionState = 'normal';

      // Scenario G: Reject stateful DB service, then register stateless HTTP service, scale & route via L7 LB!
      const badSvc = await nodeA!.client.post('/compute/services', {
        name: 'postgres-db',
        image: pinnedImg,
        imageDigest: pinnedDigest,
        servicePort: 5432,
        stateOwnership: 'external_stateful',
      });
      expect(badSvc.status).toBe(400);

      const serviceInput = {
        name: 'stateless-hello',
        image: pinnedImg,
        imageDigest: pinnedDigest,
        servicePort: 8080,
        healthCheckPath: '/health',
        command: [
          'node',
          '-e',
          `require('http').createServer((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true,path:req.url}))}).listen(8080,'0.0.0.0')`,
        ],
        minReplicas: 1,
        maxReplicas: 3,
        routingStrategy: 'local_preferred',
      };
      const goodSvc = await nodeA!.client.post('/compute/services', serviceInput);
      expect(goodSvc.status).toBe(200);

      const scaled = await nodeA!.client.post(`/compute/services/${goodSvc.body.id}/scale`, {
        demandLatencyMs: 600,
        drainAction: 'drain',
      });
      expect(scaled.status).toBe(200);
      expect(scaled.body.healthyReplicaCount).toBeGreaterThanOrEqual(1);
      expect(scaled.body.routingState.haproxyConfigPreview).toContain('backend servix_stateless-hello');

      const routed = await nodeA!.client.post(`/compute/services/${goodSvc.body.id}/route-test`, {
        path: '/health',
        method: 'GET',
      });
      expect(routed.status).toBe(200);
      expect(routed.body.statusCode).toBe(200);
      expect(routed.body.body).toEqual({ ok: true, path: '/health' });

      // Scenario F: Graceful Drain + Sharing OFF blocks new remote execution without breaking local API
      const drainDown = await nodeA!.client.post(`/compute/services/${goodSvc.body.id}/scale`, {
        desiredRemoteReplicas: 0,
        drainAction: 'drain',
      });
      expect(drainDown.status).toBe(200);
      const offB = await nodeB!.client.put('/compute/sharing', { resourceSharingEnabled: false, drainAction: 'reclaim' });
      expect(offB.status).toBe(200);
      expect(offB.body.resourceSharingEnabled).toBe(false);

      // Scenario H: Reciprocal cooperation — reverse roles so B gets assistance while A provides!
      await nodeB!.client.put('/compute/sharing', { resourceSharingEnabled: true });
      haA!.state.cpuUtilPct = 10;
      haB!.state.cpuUtilPct = 92;
      await nodeB!.client.get('/compute/pool?refresh=1');
      const dryB = await nodeB!.client.post('/compute/plans/dry-run', baseDatasetSpec);
      expect(dryB.status).toBe(200);
      expect(dryB.body.compatible).toBe(true);

      // Final Phase: Real isolated scientific_processing execution across distributed nodes
      haB!.state.cpuUtilPct = 10;
      haA!.state.cpuUtilPct = 60;
      await nodeA!.client.get('/compute/pool?refresh=1');
      const sciPlan = await nodeA!.client.post('/compute/plans', {
        name: 'final-scientific-monte-carlo',
        adapterId: 'scientific_processing',
        category: 'scientific',
        operation: 'monte_carlo_pi',
        input: { unitCount: 8, iterationsPerUnit: 500, seed: 42 },
        capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'],
        distributionStrategy: 'parallel_batch',
        sideEffects: 'none',
        idempotent: true,
        duplicateExecutionTolerant: true,
        stateOwnership: 'shared_stateless',
        dataLocality: 'any',
        networkSensitivity: 'low',
        perItemMs: 40,
        maxPartitions: 2,
        executeSynchronously: true,
        image: pinnedImg,
        imageDigest: pinnedDigest,
      });
      expect(sciPlan.status).toBe(200);
      expect(sciPlan.body.state).toBe('completed');
      expect(sciPlan.body.executionMode).toBe(sciPlan.body.measuredDistributedMs == null ? 'local_isolated' : 'distributed_isolated');
      expect(Number(sciPlan.body.outputSummary.result)).toBeGreaterThan(2.9);
      expect(Number(sciPlan.body.outputSummary.result)).toBeLessThan(3.4);

      // Final Phase: Real authenticated HTTP L7 ingress endpoint reaching both local AND remote replicas
      const svc2 = await nodeA!.client.post('/compute/services', {
        name: 'stateless-ingress',
        image: pinnedImg,
        imageDigest: pinnedDigest,
        servicePort: 8081,
        healthCheckPath: '/health',
        command: [
          'node',
          '-e',
          `require('http').createServer((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true,path:req.url,ingress:true}))}).listen(8081,'0.0.0.0')`,
        ],
        minReplicas: 1,
        maxReplicas: 3,
        routingStrategy: 'weighted_health',
      });
      expect(svc2.status).toBe(200);
      await nodeA!.client.put('/compute/scheduler', { serviceReplicationEnabled: true, serviceLoadBalancingEnabled: true });
      const scaledRemoteSvc = await nodeA!.client.post(`/compute/services/${svc2.body.id}/scale`, {
        demandLatencyMs: 600,
        desiredRemoteReplicas: 1,
        drainAction: 'drain',
      });
      if (scaledRemoteSvc.status !== 200) {
        throw new Error(`scale failed (${scaledRemoteSvc.status}): ${JSON.stringify(scaledRemoteSvc.body)}`);
      }
      expect(scaledRemoteSvc.status).toBe(200);
      const remoteRep = scaledRemoteSvc.body.replicas.find((r: any) => !r.isLocal && r.state === 'healthy');
      expect(remoteRep).toBeTruthy();

      const seenInstalls = new Set<string>();
      for (let i = 0; i < 12; i++) {
        const ingressRes = await (nodeA!.client.req('GET', `/api/v1/compute/services/${svc2.body.id}/ingress/health`) as Promise<any>);
        expect(ingressRes.status).toBe(200);
        expect(ingressRes.body).toEqual({ ok: true, path: '/health', ingress: true });
        expect(ingressRes.headers['x-servix-replica-id']).toBeTruthy();
        if (ingressRes.headers['x-servix-installation-id']) {
          seenInstalls.add(String(ingressRes.headers['x-servix-installation-id']));
        }
      }
      expect(seenInstalls.has(nodeB!.installationId)).toBe(true);

      await nodeA!.client.post(`/compute/services/${svc2.body.id}/scale`, { desiredRemoteReplicas: 0, drainAction: 'drain' });
      await nodeA!.client.put(`/compute/services/${svc2.body.id}`, { enabled: false });
      await nodeA!.client.put(`/compute/services/${goodSvc.body.id}`, { enabled: false });
      haA!.state.cpuUtilPct = 10;
      haB!.state.cpuUtilPct = 10;
      await Promise.all([nodeA!.client.get('/compute/pool?refresh=1'), nodeB!.client.get('/compute/pool?refresh=1')]);

      // Final Phase: GPU sharing & unsupported execution remain fail-closed
      const gpuPolicyReject = await nodeA!.client.put('/compute/policy', { gpuEnabled: true });
      expect(gpuPolicyReject.status).toBe(400);
      const gpuWlReject = await nodeA!.client.post('/compute/workloads', {
        name: 'gpu-blocked',
        category: 'batch',
        runtime: 'docker',
        image: pinnedImg,
        imageDigest: pinnedDigest,
        command: ['node', '-e', 'console.log("x")'],
        gpuCount: 1,
      });
      expect(gpuWlReject.status).toBe(400);

      // Final Phase: Supported Workload Migration compatibility gates, rollback preservation, & verified restart_relocation
      const migWl = await nodeA!.client.post('/compute/workloads', {
        name: 'migratable-task',
        category: 'batch',
        runtime: 'docker',
        image: pinnedImg,
        imageDigest: pinnedDigest,
        env: { MIGRATION_ENV: 'preserved' },
        command: ['node', '-e', 'if (process.env.MIGRATION_ENV !== "preserved") process.exit(3); setTimeout(() => console.log("migrated-ok"), 90000)'],
        cpuMillicores: 250,
        memoryBytes: 128 * 1024 * 1024,
        storageBytes: 16 * 1024 * 1024,
        maxDurationSec: 120,
        capabilities: ['remotely_executable', 'independently_executable', 'restartable', 'stateless'],
        distributionStrategy: 'local_only',
        sideEffects: 'none',
        idempotent: true,
        duplicateExecutionTolerant: true,
        stateOwnership: 'shared_stateless',
        dataLocality: 'any',
      });
      expect(migWl.status).toBe(200);
      await eventually(async () => {
        const s = await nodeA!.client.get(`/compute/workloads/${migWl.body.id}`);
        expect(s.body.state).toBe('running');
      }, 15_000, 150);
      const { peerBOnA } = await (async () => {
        const peers = await nodeA!.client.get('/connect/peers');
        return { peerBOnA: peers.body.find((x: any) => x.peerInstallationId === nodeB!.installationId) };
      })();
      expect(peerBOnA).toBeTruthy();

      // Blocked when migrationEnabled is OFF by default
      const dryBlocked = await nodeA!.client.post('/compute/migrations/dry-run', {
        targetKind: 'workload',
        targetId: migWl.body.id,
        destinationPeerId: peerBOnA.id,
        strategy: 'restart_relocation',
      });
      expect(dryBlocked.status).toBe(200);
      expect(dryBlocked.body.compatible).toBe(false);
      expect(dryBlocked.body.compatibilityReport.prerequisites.migrationEnabled).toBe(false);

      // Enable migration explicitly; CRIU checkpoint_relocation must still fail closed even when unsupported
      await nodeA!.client.put('/compute/scheduler', { migrationEnabled: true });
      const dryCriu = await nodeA!.client.post('/compute/migrations/dry-run', {
        targetKind: 'workload',
        targetId: migWl.body.id,
        destinationPeerId: peerBOnA.id,
        strategy: 'checkpoint_relocation',
        live: true,
      });
      expect(dryCriu.status).toBe(200);
      expect(dryCriu.body.compatible).toBe(false);
      expect(dryCriu.body.compatibilityReport.prerequisites.criuAvailable).toBe(false);
      expect(dryCriu.body.compatibilityReport.prerequisites.strategyImplemented).toBe(false);

      // Rollback safety check: failing destination MUST preserve active source workload
      const prevAllowList = await nodeB!.client.get('/compute/policy');
      await nodeB!.client.put('/compute/policy', { maxCpuMillicores: 100 });
      const failedDestMig = await nodeA!.client.post('/compute/migrations', {
        targetKind: 'workload',
        targetId: migWl.body.id,
        destinationPeerId: peerBOnA.id,
        strategy: 'restart_relocation',
        stopSourceAfterSuccess: true,
      });
      expect(failedDestMig.status).toBe(400);
      const srcPreserved = await nodeA!.client.get(`/compute/workloads/${migWl.body.id}`);
      if (!['queued', 'preparing', 'running'].includes(srcPreserved.body.state)) {
        const resvsA = await nodeA!.client.get('/compute/reservations?limit=50');
        const poolNow = await nodeA!.client.get('/compute/pool');
        throw new Error(`Expected preserved source workload to stay queued/preparing/running, got: ${JSON.stringify(srcPreserved.body)} | resvsA=${JSON.stringify(resvsA.body)} | poolA=${JSON.stringify(poolNow.body)}`);
      }
      const restorePolicyRes = await nodeB!.client.put('/compute/policy', {
        maxCpuMillicores: prevAllowList.body.policy.maxCpuMillicores,
      });
      expect(restorePolicyRes.status).toBe(200);
      await Promise.all([nodeB!.client.get('/compute/pool?refresh=1'), nodeA!.client.get('/compute/pool?refresh=1')]);

      // Fail after admission and Docker preparation, before destination activation.
      let rejectedStarts = 0;
      const activeBefore = haB!.driver.activeCount();
      haB!.state.beforeStart = async () => {
        rejectedStarts++;
        throw new Error('Injected destination startup failure');
      };
      const failedStart = await nodeA!.client.post('/compute/migrations', {
        targetKind: 'workload', targetId: migWl.body.id, destinationPeerId: peerBOnA.id,
        strategy: 'restart_relocation', stopSourceAfterSuccess: true,
      });
      expect(failedStart.status).toBe(200);
      expect(rejectedStarts).toBeGreaterThan(0);
      expect(failedStart.body.newWorkloadId).toBeTruthy();
      expect(['rollback_pending', 'rolled_back']).toContain(failedStart.body.state);
      await eventually(async () => {
        const result = await nodeA!.client.get('/compute/migrations/' + failedStart.body.id);
        expect(result.body.state).toBe('rolled_back');
        expect(haB!.driver.activeCount()).toBe(activeBefore);
      }, 50_000, 500);
      expect((await nodeA!.client.get('/compute/workloads/' + migWl.body.id)).body.state).toBe('running');

      // Keep the replacement in preparation while A observes B's admission response.
      let sourceAtDestinationStart: string | undefined;
      haB!.state.beforeStart = async () => {
        await new Promise((resolve) => setTimeout(resolve, 700));
        sourceAtDestinationStart = (await nodeA!.client.get(`/compute/workloads/${migWl.body.id}`)).body.state;
      };
      const migExec = await nodeA!.client.post('/compute/migrations', {
        targetKind: 'workload',
        targetId: migWl.body.id,
        destinationPeerId: peerBOnA.id,
        strategy: 'restart_relocation',
        stopSourceAfterSuccess: true,
      });
      if (migExec.status !== 200 || migExec.body.state !== 'completed') {
        throw new Error(`migExec failed (${migExec.status}): ${JSON.stringify(migExec.body)}`);
      }
      expect(migExec.status).toBe(200);
      expect(migExec.body.state).toBe('completed');
      expect(migExec.body.newWorkloadId).toBeTruthy();
      expect(migExec.body.destinationInstallationId).toBe(nodeB!.installationId);
      expect(sourceAtDestinationStart).toBe('running');
      const destination = await nodeB!.client.get(`/compute/workloads/${migExec.body.newWorkloadId}`);
      expect(destination.body.state).toBe('running');
      expect(destination.body.startedAt).toBeTruthy();
      const srcAfter = await nodeA!.client.get(`/compute/workloads/${migWl.body.id}`);
      expect(srcAfter.body.state).toBe('cancelled');
      await nodeA!.client.post(`/compute/workloads/${migExec.body.newWorkloadId}/cancel`, {});

      // The local-preferred service must now answer on B, after the source has drained.
      const moving = await nodeA!.client.post('/compute/services', { ...serviceInput, name: 'move-stateless' });
      expect(moving.status).toBe(200);
      const servicePath = `/compute/services/${moving.body.id}`;
      const initial = await nodeA!.client.post(servicePath + '/scale', { desiredRemoteReplicas: 0, drainAction: 'drain' });
      expect(initial.body.healthyReplicaCount).toBe(1);
      const beforeMove = await nodeA!.client.post(servicePath + '/route-test', { method: 'GET', path: '/before' });
      expect(beforeMove.body).toMatchObject({ isLocal: true, body: { ok: true, path: '/before' } });
      const relocation = await nodeA!.client.post('/compute/migrations', {
        targetKind: 'service', targetId: moving.body.id, destinationPeerId: peerBOnA.id,
        strategy: 'restart_relocation', stopSourceAfterSuccess: true,
      });
      expect(relocation.body).toMatchObject({ state: 'completed', destinationInstallationId: nodeB!.installationId });
      const afterMove = await nodeA!.client.post(servicePath + '/route-test', { method: 'GET', path: '/after' });
      expect(afterMove.body).toMatchObject({ isLocal: false, installationId: nodeB!.installationId,
        statusCode: 200, body: { ok: true, path: '/after' } });
      const moved = await nodeA!.client.get(servicePath);
      expect(moved.body.replicas).toContainEqual(expect.objectContaining({ id: beforeMove.body.routedReplicaId, state: 'stopped' }));
      expect(moved.body.replicas).toContainEqual(expect.objectContaining({
        id: afterMove.body.routedReplicaId, reservationId: relocation.body.reservationId, state: 'healthy',
      }));
      await nodeA!.client.put(servicePath, { enabled: false });

    },
    240_000,
  );
});
