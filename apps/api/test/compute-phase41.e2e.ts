// Author: RAUSHAN KUMAR CHAUDHARY
import { stopFixtureSlice } from './setup/compute-slice.js';
import { execFile, execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer as createHttpServer, type Server as HttpServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { createPrismaClient } from '@servix/database';
import { CONNECT_FULL_ADMIN_SCOPES } from '@servix/types';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, inject } from 'vitest';
import { ComputeCgroupManager } from '../../host-agent/src/compute/cgroups/cgroup-manager.js';
import { ComputeArtifactStore } from '../../host-agent/src/compute/isolation/artifact-store.js';
import { DockerImagePreparer } from '../../host-agent/src/compute/runtime/image-preparer.js';
import { ComputeWorkloadRegistry } from '../../host-agent/src/compute/runtime/registry.js';
import { DockerWorkloadDriver } from '../../host-agent/src/compute/runtime/docker-driver.js';

const execAsync = promisify(execFile);
const sha256Hex = (buf: Buffer | string) => createHash('sha256').update(buf).digest('hex');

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
    return { status: res.status, body: (text ? (json ? JSON.parse(text) : text) : undefined) as T };
  }

  async uploadRaw<T = any>(path: string, buf: Buffer): Promise<{ status: number; body: T }> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'PUT',
      headers: {
        origin: 'http://localhost:3210',
        'content-type': 'application/octet-stream',
        'content-length': String(buf.length),
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      body: buf,
    });
    const text = await res.text();
    const json = res.headers.get('content-type')?.includes('json');
    return { status: res.status, body: (text ? (json ? JSON.parse(text) : text) : undefined) as T };
  }

  async downloadRaw(path: string): Promise<{ status: number; data: Buffer }> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'GET',
      headers: {
        origin: 'http://localhost:3210',
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
    });
    const ab = await res.arrayBuffer();
    return { status: res.status, data: Buffer.from(ab) };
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
  artifacts: ComputeArtifactStore;
  state: {
    enabled: boolean;
    emergencyStop: boolean;
    protectionState: 'normal' | 'restricted' | 'throttling' | 'critical' | 'emergency_stop';
    cpuUtilPct: number;
    psiCpuAvg10: number;
    psiIoAvg10: number;
    diskAwaitMs: number;
    swapUsedBytes: number;
    maxCpu: number;
    maxMem: number;
    maxStorage: number;
    maxArtifactCacheBytes: number;
    policyRev: number;
  };
  close: () => Promise<void>;
}

async function startPhase41HostAgent(tag: string, cgroupSuffix: string): Promise<HostAgentHarness> {
  const dir = await mkdtemp(join(tmpdir(), `servix-p41-ha-${tag}-`));
  const storageRoot = join(dir, 'compute');
  const sockPath = join(dir, 'host-agent.sock');
  const token = `servix-phase41-e2e-token-${tag}-0123456789`;

  const state: HostAgentHarness['state'] = {
    enabled: false,
    emergencyStop: false,
    protectionState: 'normal',
    cpuUtilPct: 12,
    psiCpuAvg10: 0.2,
    psiIoAvg10: 0.1,
    diskAwaitMs: 1.5,
    swapUsedBytes: 0,
    maxCpu: 4000,
    maxMem: 2 * 1024 ** 3,
    maxStorage: 1024 ** 3,
    maxArtifactCacheBytes: 512 * 1024 ** 2,
    policyRev: 1,
  };

  cgroupSuffix += randomUUID().slice(0, 8);
  const cleanSuffix = `${tag}${cgroupSuffix}`.replace(/[^a-zA-Z0-9]/g, '');
  const cgroups = new ComputeCgroupManager({
    cgroupfsBaseDir: `/sys/fs/cgroup/servix-p41-${tag}-${cgroupSuffix}`,
    systemdSliceName: `servix-p41${cleanSuffix}.slice`,
  });
  const imagePreparer = new DockerImagePreparer(join(dir, 'img-state'));
  await imagePreparer.init();
  const artifacts = new ComputeArtifactStore();
  const driver = new DockerWorkloadDriver(
    cgroups,
    () => [storageRoot],
    (spec) => {
      if (state.emergencyStop || state.protectionState === 'critical' || state.protectionState === 'emergency_stop') return false;
      if (spec.selfOrigin) return true;
      return state.enabled;
    },
    imagePreparer,
    () => state.maxArtifactCacheBytes,
  );
  const registry = new ComputeWorkloadRegistry([driver]);

  const server: HttpServer = createHttpServer((req, res) => {
    void (async () => {
      if (req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ code: 'UNAUTHORIZED' }));
        return;
      }
      const url = new URL(req.url ?? '/', 'http://agent');
      const okJson = (obj: unknown) => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(obj));
      };
      const errJson = (status: number, msg: string) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ code: 'AGENT_ERROR', message: msg }));
      };

      try {
        if (req.method === 'PUT' && url.pathname === '/v1/compute/artifacts/upload') {
          const out = await artifacts.uploadStream({
            root: storageRoot,
            sha256: url.searchParams.get('sha256') ?? '',
            durable: url.searchParams.get('durable') === '1',
            retainOutput: url.searchParams.get('retainOutput') === '1',
            uploadId: url.searchParams.get('uploadId') ?? '',
            offset: Number(url.searchParams.get('offset') ?? 0),
            totalBytes: Number(url.searchParams.get('totalBytes') ?? 0),
            maxCacheBytes: state.maxArtifactCacheBytes,
            maxUploadBytes: Number(url.searchParams.get('maxBytes') ?? state.maxArtifactCacheBytes),
            req,
          });
          return okJson(out);
        }
        if (req.method === 'GET' && url.pathname === '/v1/compute/artifacts/download') {
          await artifacts.streamDownload(
            storageRoot,
            url.searchParams.get('sha256') ?? '',
            Number(url.searchParams.get('offset') ?? 0),
            res, url.searchParams.get('durable') === '1',
          );
          return;
        }
        if (req.method === 'GET' && url.pathname === '/v1/compute/artifacts/status') {
          return okJson(await artifacts.getStatus(storageRoot, url.searchParams.get('sha256') ?? '', url.searchParams.get('uploadId') ?? undefined, url.searchParams.get('verify') === '1', url.searchParams.get('durable') === '1'));
        }
        if (req.method === 'DELETE' && url.pathname === '/v1/compute/artifacts/partial') {
          await artifacts.deletePartial(storageRoot, url.searchParams.get('uploadId') ?? '');
          return okJson({ ok: true });
        }

        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const raw = Buffer.concat(chunks).toString('utf8');
        const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};

        if (req.method === 'GET' && url.pathname === '/v1/compute/inventory') {
          return okJson({
            collectedAt: new Date().toISOString(),
            staleAfterSec: 30,
            osName: 'Linux Phase41 Test Node',
            kernelVersion: '7.0.0',
            arch: 'x86_64',
            servixVersion: '1.2.0',
            computeProtocolVersion: '2.0',
            cpu: {
              manufacturer: 'Intel',
              model: `Node ${tag}`,
              arch: 'x86_64',
              physicalCores: 8,
              logicalProcessors: 8,
              effectiveMillicores: 8_000,
              existingQuotaMillicores: null,
              existingAffinityCpus: null,
              utilizationPct: state.cpuUtilPct,
              sharedUsageMillicores: 0,
              nonSharedDemandMillicores: Math.round((8_000 * state.cpuUtilPct) / 100),
              loadAverage: [state.cpuUtilPct > 70 ? 8.2 : 0.4, 0.3, 0.2],
              runnableTasks: state.cpuUtilPct > 70 ? 10 : 1,
              temperatureC: 42,
              frequencyMhz: 2600,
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
                mountPoint: '/',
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
            gpus: [],
            network: { iface: 'eth0', linkSpeedMbps: 10_000, rxBps: 1000, txBps: 1000, utilizationPct: 0.1, bandwidthEnforcementSupported: false },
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
              unsupportedReasons: ['kvm_libvirt driver not registered in this phase'],
            },
            telemetryComplete: true,
            missingMetrics: [],
          });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/sharing/sync') {
          return okJson({ resourceSharingEnabled: body.resourceSharingEnabled, configRevision: body.configRevision });
        }
        if (req.method === 'POST' && url.pathname === '/v1/compute/policy/sync') {
          state.enabled = Boolean(body.enabled);
          state.emergencyStop = Boolean(body.emergencyStopActive);
          state.maxCpu = Number(body.maxCpuMillicores ?? 0);
          state.maxMem = Number(body.maxMemoryBytes ?? 0);
          state.maxStorage = Number(body.maxStorageBytes ?? 0);
          state.policyRev = Number(body.policyRevision ?? 1);
          if (body.maxArtifactCacheBytes != null) state.maxArtifactCacheBytes = Number(body.maxArtifactCacheBytes);
          imagePreparer.updatePolicy({
            allowImagePull: Boolean(body.allowImagePull),
            approvedRegistries: Array.isArray(body.approvedRegistries) ? body.approvedRegistries.map(String) : [],
            approvedImagePatterns: Array.isArray(body.approvedImagePatterns) ? body.approvedImagePatterns.map(String) : [],
          });
          return okJson({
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

        if (req.method === 'GET' && url.pathname === '/v1/compute/protection') {
          const effState = state.emergencyStop ? 'emergency_stop' : !state.enabled ? 'disabled' : state.protectionState;
          return okJson({
            state: effState,
            evaluatedAt: new Date().toISOString(),
            autonomousMode: true,
            productionCpuPct: state.cpuUtilPct,
            sharedCpuMillicores: 0,
            currentSharedCpuBudgetMillicores: state.enabled && !state.emergencyStop ? state.maxCpu : 0,
            productionMemoryAvailableBytes: 12 * 1024 ** 3,
            sharedMemoryCurrentBytes: 0,
            currentSharedMemoryBudgetBytes: state.enabled && !state.emergencyStop ? state.maxMem : 0,
            cpuPressureAvg10: state.psiCpuAvg10,
            memoryPressureAvg10: 0.1,
            ioPressureAvg10: state.psiIoAvg10,
            criticalServicesHealthy: state.protectionState !== 'critical',
            unhealthyServices: [],
            activeDiagnosticCount: 0,
            activeWorkloadCount: driver.activeCount(),
            throttleActive: effState === 'throttling',
            emergencyStopActive: state.emergencyStop,
            recoveringUntil: null,
            oomEventsObserved: 0,
            lastAppliedEnforcement: null,
            recentEvents: [],
          });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/emergency-stop') {
          state.emergencyStop = true;
          state.enabled = false;
          state.protectionState = 'emergency_stop';
          const terminatedCount = await registry.terminateAll('emergency_stop');
          return okJson({ terminatedCount, snapshot: { activeWorkloadCount: driver.activeCount() } });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/emergency-stop/clear') {
          state.emergencyStop = false;
          state.protectionState = 'normal';
          return okJson({ state: 'normal' });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/reconcile') {
          const results = await registry.reconcile([storageRoot]);
          return okJson({
            reachable: true,
            orphansFound: results.length,
            orphansCleaned: results.filter((r) => r.ok).length,
            activeAllocationIds: registry.listActive().map((a) => a.allocationId),
            managedCgroupAllocationIds: [],
            failedCleanups: [],
          });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/workloads/validate') {
          driver.validate(body.spec ?? body);
          return okJson({ ok: true });
        }
        if (req.method === 'POST' && url.pathname === '/v1/compute/workloads/prepare') {
          return okJson(await driver.prepare(body.spec ?? body));
        }
        if (req.method === 'POST' && url.pathname === '/v1/compute/workloads/start') {
          return okJson(await driver.start(String(body.allocationId)));
        }
        if (req.method === 'POST' && url.pathname === '/v1/compute/workloads/renew-lease') {
          return okJson(await driver.renewLease(String(body.allocationId), Number(body.leaseExpiresAt), body.leaseSeq == null ? undefined : Number(body.leaseSeq)));
        }
        if (req.method === 'GET' && url.pathname === '/v1/compute/images/pulls') {
          return okJson({ pulls: imagePreparer.listStatuses() });
        }
        if (req.method === 'GET' && url.pathname === '/v1/compute/workloads/status') {
          return okJson(await driver.getStatus(String(url.searchParams.get('allocationId'))));
        }
        if (req.method === 'GET' && url.pathname === '/v1/compute/workloads/logs') {
          return okJson(await driver.readLogs(String(url.searchParams.get('allocationId')), Number(url.searchParams.get('tail') ?? 200)));
        }
        if (req.method === 'POST' && url.pathname === '/v1/compute/workloads/cancel') {
          return okJson(await driver.cancel(String(body.allocationId)));
        }
        if (req.method === 'POST' && url.pathname === '/v1/compute/workloads/terminate') {
          return okJson(await driver.terminate(String(body.allocationId)));
        }
        if (req.method === 'POST' && url.pathname === '/v1/compute/workloads/collect-results') {
          return okJson(await driver.collectResults(String(body.allocationId), {
            includeContent: Boolean(body.includeContent),
            maxBytes: body.maxBytes == null ? undefined : Number(body.maxBytes),
          }));
        }
        return okJson({ ok: true });
      } catch (e) {
        return errJson(500, e instanceof Error ? e.message : String(e));
      }
    })();
  });

  await new Promise<void>((resolveListen) => server.listen(sockPath, resolveListen));
  return {
    sockPath,
    token,
    dir,
    storageRoot,
    driver,
    artifacts,
    state,
    close: async () => {
      await registry.terminateAll('emergency_stop').catch(() => undefined);
      server.closeAllConnections?.();
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
      await stopFixtureSlice(cgroups.systemdSliceName);
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    },
  };
}

interface SpawnedNode {
  tag: string;
  dbName: string;
  dbUrl: string;
  adminUrl: string;
  port: number;
  redisDbIndex: number;
  hostAgent: HostAgentHarness;
  proc: ChildProcess;
  client: DirectClient;
  email: string;
  password: string;
  orgId: string;
  userId: string;
  installationId: string;
}

const activeProcs = new Set<ChildProcess>();
const procLogsByProc = new Map<ChildProcess, string[]>();
const activeDbs: Array<{ dbName: string; adminUrl: string }> = [];
let sharedRedisBaseUrl = '';

async function startEphemeralRedis(): Promise<string> {
  if (process.env.TEST_REDIS_URL) return process.env.TEST_REDIS_URL;
  const port = await freePort();
  const proc = spawn('redis-server', ['--port', String(port), '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no', '--dir', tmpdir()], {
    stdio: 'ignore',
  });
  activeProcs.add(proc);
  const { createConnection } = await import('node:net');
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const ok = await new Promise<boolean>((resolvePing) => {
      const sock = createConnection(port, '127.0.0.1');
      sock.once('connect', () => sock.write('*1\r\n$4\r\nPING\r\n'));
      sock.once('data', (d) => {
        sock.destroy();
        resolvePing(d.toString().includes('PONG'));
      });
      sock.once('error', () => resolvePing(false));
    });
    if (ok) return `redis://127.0.0.1:${port}/15`;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Ephemeral redis failed');
}

async function terminateProc(proc: ChildProcess | undefined): Promise<void> {
  if (!proc) return;
  proc.stdout?.destroy();
  proc.stderr?.destroy();
  if (proc.exitCode !== null || proc.killed) return;
  await new Promise<void>((resolveExit) => {
    const t = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch { /* ignore */ }
      resolveExit();
    }, 1000);
    proc.once('exit', () => { clearTimeout(t); resolveExit(); });
    try { proc.kill('SIGTERM'); } catch { clearTimeout(t); resolveExit(); }
  });
}

async function launchApiProcess(dbUrl: string, redisDbIndex: number, hostAgent: HostAgentHarness, tag: string, port: number): Promise<ChildProcess> {
  const baseRedis = new URL(sharedRedisBaseUrl || process.env.TEST_REDIS_URL || 'redis://127.0.0.1:6390/15');
  baseRedis.pathname = `/${redisDbIndex}`;

  const proc = spawn(process.execPath, ['dist-test/main.js'], {
    cwd: resolve(import.meta.dirname, '..'),
    env: {
      SERVIX_SKILLS_DIR: '/nonexistent/servix-skills',
      SERVIX_COMPUTE_MAX_LOCAL_ACTIVE: '3',
      SERVIX_COMPUTE_AUTONOMOUS_LOOP: 'true',
      SERVIX_COMPUTE_LOOP_MS: '350',
      PATH: process.env.PATH,
      NODE_ENV: 'test',
      LOG_LEVEL: 'warn',
      API_PORT: String(port),
      API_HOST: '0.0.0.0',
      DATABASE_URL: dbUrl,
      REDIS_URL: baseRedis.toString(),
      BETTER_AUTH_SECRET: `phase41-e2e-secret-${tag}-0123456789012345`,
      BETTER_AUTH_URL: 'http://localhost:3210',
      WEB_URL: 'http://localhost:3210',
      WEB_PORT: String(port),
      HOST_AGENT_SOCKET: hostAgent.sockPath,
      HOST_AGENT_TOKEN: hostAgent.token,
      API_RATE_LIMIT_PER_MIN: '100000',
      ...(process.env.ENCRYPTION_KEY ? { ENCRYPTION_KEY: process.env.ENCRYPTION_KEY } : {}),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activeProcs.add(proc);
  const logs: string[] = [];
  procLogsByProc.set(proc, logs);
  const pushLog = (c: Buffer) => {
    logs.push(c.toString('utf8'));
    if (logs.length > 80) logs.shift();
  };
  proc.stdout?.on('data', pushLog);
  proc.stderr?.on('data', pushLog);
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/api/v1/health`)).ok) return proc;
    } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Node ${tag} failed health check`);
}

async function spawnStandaloneNode(baseDbUrl: string, redisDbIndex: number, hostAgent: HostAgentHarness, tag: string): Promise<SpawnedNode> {
  const base = new URL(baseDbUrl);
  const dbName = `${base.pathname.slice(1)}_p41_${tag.toLowerCase()}_${randomUUID().slice(0, 6)}`;
  const admin = new URL(base.toString());
  admin.pathname = '/postgres';
  const peerDb = new URL(base.toString());
  peerDb.pathname = `/${dbName}`;

  const ac = new pg.Client({ connectionString: admin.toString() });
  await ac.connect();
  try {
    await ac.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await ac.query(`CREATE DATABASE ${dbName}`);
    await ac.query(`ALTER DATABASE ${dbName} SET timezone TO 'UTC'`);
  } finally {
    await ac.end();
  }
  activeDbs.push({ dbName, adminUrl: admin.toString() });

  execFileSync(
    'bash',
    ['-c', 'set -o pipefail; pg_dump --schema-only --no-owner --no-acl "$SRC_DB" | psql -1 -v ON_ERROR_STOP=1 -q "$DST_DB"'],
    { env: { ...process.env, SRC_DB: base.toString(), DST_DB: peerDb.toString() }, stdio: 'ignore' },
  );

  const peerPrisma = createPrismaClient(peerDb.toString());
  const email = `p41-${tag.toLowerCase()}-${randomUUID().slice(0, 6)}@example.com`;
  const password = `Str0ng!Phase41#${tag}`;
  const user = await peerPrisma.user.create({
    data: {
      name: `Phase41 Node ${tag}`,
      email,
      accounts: { create: { accountId: email, providerId: 'credential', password: await hashPassword(password) } },
    },
  });
  await peerPrisma.account.updateMany({ where: { userId: user.id }, data: { accountId: user.id } });
  const org = await peerPrisma.organization.create({
    data: {
      name: `Phase41 Org ${tag}`,
      slug: `p41-${tag.toLowerCase()}-${randomUUID().slice(0, 6)}`,
      kind: 'company',
      industry: 'Software & IT Services',
      size: '1-10',
      country: 'JP',
      timezone: 'Asia/Tokyo',
      hostOwner: true,
      members: { create: { userId: user.id, role: 'owner', title: 'Administrator' } },
    },
  });
  await peerPrisma.$disconnect();

  const port = await freePort();
  const proc = await launchApiProcess(peerDb.toString(), redisDbIndex, hostAgent, tag, port);
  const dc = new DirectClient(`http://127.0.0.1:${port}`);
  expect((await dc.req('POST', '/api/auth/sign-in/email', { email, password }, { 'x-forwarded-for': `10.44.${redisDbIndex}.2` })).status).toBe(200);
  expect((await dc.post('/me/step-up', { password })).status).toBe(200);
  const idRes = await dc.get('/connect/identity');
  expect(idRes.status).toBe(200);

  return {
    tag,
    dbName,
    dbUrl: peerDb.toString(),
    adminUrl: admin.toString(),
    port,
    redisDbIndex,
    hostAgent,
    proc,
    client: dc,
    email,
    password,
    orgId: org.id,
    userId: user.id,
    installationId: idRes.body.installationId,
  };
}

async function pairTwoNodes(requester: DirectClient, target: DirectClient, targetAddr: string, scopes: string[], targetUserId: string) {
  const idRes = await target.get('/connect/identity');
  const code = await target.post('/connect/pairing-code', { ttlMinutes: 10 });
  const sent = await requester.post('/connect/requests', {
    address: targetAddr,
    expectedFingerprint: idRes.body.fingerprint,
    authMethod: 'pairing_code',
    pairingCode: code.body.code,
    requestedScopes: scopes,
  });
  expect([200, 201]).toContain(sent.status);
  const reqOnTarget = await eventually(async () => {
    const r = await target.get('/connect/requests');
    const found = r.body.find((x: any) => x.status === 'pending_approval' && x.direction === 'incoming');
    expect(found).toBeTruthy();
    return found;
  });
  const acc = await target.post(`/connect/requests/${reqOnTarget.id}/accept`, {
    grantedScopes: scopes,
    delegatedUserId: targetUserId,
  });
  expect([200, 201]).toContain(acc.status);
  const peerOnReq = await eventually(async () => {
    await requester.get('/connect/requests');
    const p = await requester.get('/connect/peers');
    const match = p.body.find((x: any) => x.peerInstallationId === idRes.body.installationId && x.trustStatus === 'trusted');
    expect(match).toBeTruthy();
    return match;
  });
  return { peerOnRequester: peerOnReq, peerOnTarget: acc.body };
}

describe('Servix Compute Phase 4.1 — Autonomous Cooperation, Streaming Artifacts & Hardening E2E', async () => {
  let { stdout: imgStdout } = await execAsync('docker', [
    'image', 'ls', '--digests', '--filter', 'reference=alpine', '--format', '{{.Repository}}@{{.Digest}}',
  ], { timeout: 10_000 }).catch(() => ({ stdout: '' }));
  let pinnedImg = imgStdout.trim().split('\n').find((l) => /^alpine@sha256:[a-f0-9]{64}$/.test(l)) ?? '';
  if (!pinnedImg) {
    const pyOut = await execAsync('docker', [
      'image', 'ls', '--digests', '--filter', 'reference=python', '--format', '{{.Repository}}@{{.Digest}}',
    ], { timeout: 10_000 }).catch(() => ({ stdout: '' }));
    pinnedImg = pyOut.stdout.trim().split('\n').find((l) => /^python@sha256:[a-f0-9]{64}$/.test(l)) ?? '';
  }
  const pinnedDigest = pinnedImg ? pinnedImg.split('@')[1]! : 'sha256:' + 'a'.repeat(64);

  const COMPUTE_SCOPES = [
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
  ];

  let haA: HostAgentHarness | undefined;
  let haB: HostAgentHarness | undefined;
  let haC: HostAgentHarness | undefined;
  let nodeA: SpawnedNode | undefined;
  let nodeB: SpawnedNode | undefined;
  let nodeC: SpawnedNode | undefined;
  let pairAB: { peerOnRequester: any; peerOnTarget: any };
  let pairAC: { peerOnRequester: any; peerOnTarget: any };

  beforeAll(async () => {
    const dbUrl = inject('dbUrl');
    sharedRedisBaseUrl = await startEphemeralRedis();
    haA = await startPhase41HostAgent('A', String(process.pid));
    haB = await startPhase41HostAgent('B', String(process.pid));
    haC = await startPhase41HostAgent('C', String(process.pid));

    nodeA = await spawnStandaloneNode(dbUrl, 11, haA, 'A');
    nodeB = await spawnStandaloneNode(dbUrl, 12, haB, 'B');
    nodeC = await spawnStandaloneNode(dbUrl, 13, haC, 'C');

    pairAB = await pairTwoNodes(nodeA.client, nodeB.client, `http://127.0.0.1:${nodeB.port}`, COMPUTE_SCOPES, nodeB.userId);
    pairAC = await pairTwoNodes(nodeA.client, nodeC.client, `http://127.0.0.1:${nodeC.port}`, COMPUTE_SCOPES, nodeC.userId);
    await nodeA.client.req('PATCH', `/api/v1/connect/peers/${pairAC.peerOnRequester.id}`, {
      delegatedUserId: nodeA.userId,
      inboundPermissions: COMPUTE_SCOPES,
    });
    await nodeA.client.req('PATCH', `/api/v1/connect/peers/${pairAB.peerOnRequester.id}`, {
      delegatedUserId: nodeA.userId,
      inboundPermissions: COMPUTE_SCOPES,
    });
    await nodeC.client.post(`/connect/peers/${pairAC.peerOnTarget.id}/reconnect`, {});
  }, 150_000);

  afterAll(async () => {
    await Promise.all([...activeProcs].map((p) => terminateProc(p)));
    activeProcs.clear();
    await Promise.all([haA?.close(), haB?.close(), haC?.close()]);
    if (activeDbs.length > 0) {
      const c = new pg.Client({ connectionString: activeDbs[0]!.adminUrl });
      await c.connect().catch(() => undefined);
      for (const { dbName } of activeDbs) {
        await c.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`).catch(() => undefined);
      }
      await c.end().catch(() => undefined);
    }
  }, 45_000);

  it.skipIf(!pinnedImg || process.getuid?.() !== 0)(
    'enforces Resource Sharing master switch, conservative defaults, persistence, autonomous cooperation + pull work stealing, streaming artifacts, image pull denial, and autonomous lease expiry',
    async () => {
      // 1. Default settings: sharing is OFF on all installations
      const defA = await nodeA!.client.get('/compute/scheduler');
      const defB = await nodeB!.client.get('/compute/scheduler');
      expect(defA.status).toBe(200);
      expect(defA.body.resourceSharingEnabled).toBe(false);
      expect(defB.body.resourceSharingEnabled).toBe(false);

      // Enable contribution policies on B & C (still blocked from sharing while master switch is OFF!)
      for (const [node, peerId] of [
        [nodeB!, pairAB.peerOnTarget.id],
        [nodeC!, pairAC.peerOnTarget.id],
      ] as const) {
        await node.client.put('/compute/policy', {
          enabled: true,
          mode: 'dynamic',
          maxCpuMillicores: 4000,
          maxMemoryBytes: 2 * 1024 ** 3,
          maxStorageBytes: 512 * 1024 ** 2,
          maxConcurrentWorkloads: 10,
          minCpuHeadroomPct: 10,
          minAvailableMemoryBytes: 256 * 1024 * 1024,
          allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'file_compression', 'image_processing', 'scientific'],
          allowedRuntimes: ['docker'],
          approvedStoragePaths: ['/tmp/servix-compute'],
          allowImagePull: false,
        });
        await node.client.put(`/compute/peer-grants/${peerId}`, {
          enabled: true,
          allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'file_compression', 'image_processing', 'scientific'],
          allowedRuntimes: ['docker'],
        });
      }

      // Pool sees 0 eligible CPU on B when B sharing is OFF
      const poolDisabled = await nodeA!.client.get('/compute/pool?refresh=1');
      const nodeBEntryDisabled = poolDisabled.body.nodes.find((n: any) => n.installationId === nodeB!.installationId);
      expect(nodeBEntryDisabled.capacity.eligibleCpuMillicores).toBe(0);

      // Local-only workload MUST still execute cleanly even while Resource Sharing master switch is OFF!
      const localTask = await nodeA!.client.post('/compute/workloads', {
        name: 'local-while-sharing-off',
        category: 'data_processing',
        runtime: 'docker',
        image: pinnedImg,
        imageDigest: pinnedDigest,
        command: ['sh', '-c', 'printf local-ok > /workspace/outputs/out.txt'],
      });
      expect(localTask.status).toBe(200);
      expect(localTask.body.distributionStrategy).toBe('local_only');
      expect(localTask.body.maxRetries).toBe(0);
      expect(localTask.body.workStealEligible).toBe(false);
      await eventually(async () => {
        const st = await nodeA!.client.get(`/compute/workloads/${localTask.body.id}`);
        expect(st.body.state).toBe('completed');
        expect(st.body.executionInstallationId).toBe(nodeA!.installationId);
      }, 30_000, 200);

      // Unapproved missing image is rejected fail-closed when allowImagePull=false
      const badImg = await nodeA!.client.post('/compute/workloads', {
        name: 'missing-image-fail',
        category: 'general',
        runtime: 'docker',
        image: `ghcr.io/example/nonexistent@sha256:${'b'.repeat(64)}`,
        imageDigest: `sha256:${'b'.repeat(64)}`,
        command: ['echo', 'nope'],
      });
      expect(badImg.status).toBe(200);
      await eventually(async () => {
        const st = await nodeA!.client.get(`/compute/workloads/${badImg.body.id}`);
        expect(st.body.state).toBe('failed');
        expect(st.body.failureReason).toMatch(/pull|unavailable|prohibited/i);
      }, 20_000, 200);

      // 2. Enable Resource Sharing master switch + verify persistence across API restart
      const toggleOnB = await nodeB!.client.put('/compute/sharing', { resourceSharingEnabled: true });
      expect(toggleOnB.status).toBe(200);
      expect(toggleOnB.body.resourceSharingEnabled).toBe(true);

      await terminateProc(nodeB!.proc);
      activeProcs.delete(nodeB!.proc);
      nodeB!.proc = await launchApiProcess(nodeB!.dbUrl, nodeB!.redisDbIndex, haB!, 'B', nodeB!.port);
      const afterRestartB = await nodeB!.client.get('/compute/scheduler');
      expect(afterRestartB.body.resourceSharingEnabled).toBe(true);
      await nodeB!.client.get('/compute/pool?refresh=1');

      await nodeC!.client.put('/compute/sharing', { resourceSharingEnabled: true });
      await nodeA!.client.put('/compute/sharing', { resourceSharingEnabled: true });

      // Dry-run network-aware decision: tiny compute task eligible when benefit>=0 vs huge 2GB payload retained locally
      await nodeA!.client.put('/compute/scheduler', {
        resourceSharingEnabled: true,
        mode: 'automatic_assistance',
        consumptionEnabled: true,
        assistanceEnabled: true,
        workStealingEnabled: true,
        cpuOverloadThresholdPct: 75,
        ioPsiOverloadThreshold: 15,
        diskLatencyThresholdMs: 30,
        queueBacklogThreshold: 2,
        sustainedSampleCount: 1,
        minEstimatedBenefitMs: 0,
        minEstimatedImprovementPct: 0,
      });
      await nodeC!.client.put('/compute/scheduler', {
        resourceSharingEnabled: true,
        mode: 'balanced_execution',
        consumptionEnabled: true,
        assistanceEnabled: true,
        workStealingEnabled: true,
        maxInboundPerPeer: 10,
        minEstimatedBenefitMs: 0,
        minEstimatedImprovementPct: 0,
      });
      await nodeB!.client.put('/compute/scheduler', { maxInboundPerPeer: 10 });

      // 3. Autonomous Cooperative Scheduling + Pull Work Stealing (ZERO manual /rebalance calls!)
      // Simulate real CPU + I/O overload on Server A
      haA!.state.cpuUtilPct = 91;
      haA!.state.psiCpuAvg10 = 32;
      haA!.state.psiIoAvg10 = 28;
      haA!.state.diskAwaitMs = 70;
      await nodeA!.client.get('/compute/pool?refresh=1');
      await nodeC!.client.get('/compute/pool?refresh=1');

      // Dry-run network-aware decision under overload: a 384 MiB input requires more than a connectivity probe
      const dryHuge = await nodeA!.client.post('/compute/scheduler/dry-run', {
        name: 'dry-huge-transfer',
        category: 'data_processing',
        runtime: 'docker',
        image: pinnedImg,
        imageDigest: pinnedDigest,
        command: ['echo', 'fast'],
        inputArtifacts: [{ relativePath: 'huge.bin', sha256: 'c'.repeat(64), sizeBytes: 384 * 1024 * 1024, transferMode: 'stream' }],
        storageBytes: 400 * 1024 * 1024,
        maxDurationSec: 2,
        capabilities: ['remotely_executable', 'independently_executable', 'stateless'],
        distributionStrategy: 'offload_single',
        sideEffects: 'none',
        idempotent: true,
        stateOwnership: 'shared_stateless',
        dataLocality: 'any',
      });
      expect(dryHuge.status).toBe(200);
      expect(dryHuge.body.wouldDistribute).toBe(false);
      expect(dryHuge.body.decision).toBe('scheduled_local');
      expect(dryHuge.body.reason).toMatch(/retained|local/i);
      const remoteCand = dryHuge.body.candidates.find((c: any) => c.installationId === nodeB!.installationId);
      expect(remoteCand).toMatchObject({ eligible: false, networkConfidence: 'estimated' });
      expect(remoteCand.estimatedTransferMs).toBeGreaterThan(0);
      expect(remoteCand.rejectionReason).toContain('Network measurement confidence');

      const autoTasks = Array.from({ length: 12 }, (_, idx) => {
        const n = idx + 1;
        const payload = Buffer.from(String(n));
        return {
          name: `auto-p41-${n}`,
          category: 'data_processing' as const,
          runtime: 'docker' as const,
          image: pinnedImg,
          imageDigest: pinnedDigest,
          command: ['sh', '-c', 'x=$(cat /workspace/inputs/n.txt); printf "%s" "$((x * 3 + 1))" > /workspace/outputs/res.txt'],
          inputArtifacts: [{ relativePath: 'n.txt', sha256: sha256Hex(payload), dataBase64: payload.toString('base64') }],
          outputDeclarations: [{ relativePath: 'res.txt', required: true }],
          cpuMillicores: 200,
          memoryBytes: 32 * 1024 * 1024,
          storageBytes: 8 * 1024 * 1024,
          pidsLimit: 12,
          maxDurationSec: 30,
          capabilities: ['remotely_executable', 'independently_executable', 'stateless', 'restartable', 'preemptible'] as const,
          distributionStrategy: 'parallel_batch' as const,
          maxRetries: 1,
          workStealEligible: true,
          sideEffects: 'none' as const,
          idempotent: true,
          duplicateExecutionTolerant: true,
          stateOwnership: 'shared_stateless' as const,
          preemptionBehavior: 'terminate_and_retry' as const,
          dataLocality: 'any' as const,
        };
      });
      const autoBatch = await nodeA!.client.post('/compute/batches', {
        name: 'Autonomous Phase 4.1 Batch',
        category: 'data_processing',
        preserveOrder: false,
        tasks: autoTasks,
      });
      expect(autoBatch.status).toBe(200);

      // Poll ONLY status — do NOT call /compute/scheduler/rebalance!
      const doneBatch = await eventually(async () => {
        const list = await nodeA!.client.get('/compute/batches?limit=10');
        const b = list.body.find((x: any) => x.id === autoBatch.body.batchId);
        expect(b).toBeTruthy();
        if (b.failedTasks > 0) {
          throw new Error(`Autonomous batch had failed tasks: ${JSON.stringify(b)}`);
        }
        expect(b.completedTasks).toBe(12);
        expect(b.status).toBe('completed');
        return b;
      }, 120_000, 750);
      expect(doneBatch.remoteTasks).toBeGreaterThanOrEqual(4);

      // Verify cooperation telemetry shows real network metrics and distributed %
      const coop = await nodeA!.client.get('/compute/cooperation');
      expect(coop.status).toBe(200);
      expect(coop.body.resourceSharingEnabled).toBe(true);
      expect(coop.body.totalTasksOffloaded).toBeGreaterThanOrEqual(4);
      expect(coop.body.distributedEligiblePct).toBeGreaterThan(0);

      // 4. Scalable Chunked Binary Artifact Upload (> 128 KiB), Remote Execution, and Binary Download
      const bigInput = randomBytes(140 * 1024);
      const bigSha = sha256Hex(bigInput);
      const resultSha = sha256Hex(Buffer.concat([bigInput, Buffer.from('done')]));
      const upRes = await nodeA!.client.uploadRaw(
        `/api/v1/compute/workloads/artifacts/upload?sha256=${bigSha}&totalBytes=${bigInput.length}`,
        bigInput,
      );
      expect(upRes.status).toBe(200);
      expect(upRes.body.sha256).toBe(bigSha);

      const streamWl = await nodeA!.client.post('/compute/workloads', {
        name: 'streamed-binary-hash',
        category: 'data_processing',
        runtime: 'docker',
        image: pinnedImg,
        imageDigest: pinnedDigest,
        command: ['sh', '-c', '(cat /workspace/inputs/blob.bin; printf done) > /workspace/outputs/copy.bin'],
        inputArtifacts: [{ relativePath: 'blob.bin', sha256: bigSha, sizeBytes: bigInput.length, transferMode: 'stream' }],
        outputDeclarations: [{ relativePath: 'copy.bin', required: true }],
        cpuMillicores: 250,
        memoryBytes: 48 * 1024 * 1024,
        storageBytes: 32 * 1024 * 1024,
        pidsLimit: 12,
        maxDurationSec: 30,
        targetInstallationId: nodeB!.installationId,
        capabilities: ['remotely_executable', 'independently_executable', 'stateless', 'restartable', 'preemptible'],
        distributionStrategy: 'offload_single',
        sideEffects: 'none',
        idempotent: true,
        duplicateExecutionTolerant: true,
        stateOwnership: 'shared_stateless',
        preemptionBehavior: 'terminate_and_retry',
        dataLocality: 'any',
      });
      expect(streamWl.status).toBe(200);
      await eventually(async () => {
        const st = await nodeA!.client.get(`/compute/workloads/${streamWl.body.id}`);
        if (st.body.state === 'failed') {
          const logsB = (procLogsByProc.get(nodeB!.proc) ?? []).join('');
          const logsA = (procLogsByProc.get(nodeA!.proc) ?? []).join('');
          throw new Error(`Streamed workload failed: ${st.body.failureReason}\nattempts=${JSON.stringify(st.body.attempts)}\nNodeBLogs=${logsB}\nNodeALogs=${logsA}`);
        }
        expect(st.body.state).toBe('completed');
        expect(st.body.executionInstallationId).toBe(nodeB!.installationId);
      }, 45_000, 300);

      // Verify /compute/images/pulls endpoint & output CAS download + artifact transfer progress
      const pullsRes = await nodeB!.client.get('/compute/images/pulls');
      expect(pullsRes.status).toBe(200);
      expect(Array.isArray(pullsRes.body.pulls)).toBe(true);

      const streamWlDetail = await nodeA!.client.get(`/compute/workloads/${streamWl.body.id}`);
      expect(streamWlDetail.status).toBe(200);
      expect(Array.isArray(streamWlDetail.body.artifacts)).toBe(true);
      expect(streamWlDetail.body.artifacts.some((a: any) => a.transferStatus === 'complete' && a.sha256 === bigSha)).toBe(true);

      // Destroy only the test origin copy and require recovery before disconnecting the peer.
      await rm(join(haA!.storageRoot, 'results', resultSha));
      const repaired = await nodeA!.client.downloadRaw(`/api/v1/compute/workloads/${streamWl.body.id}/artifacts/${resultSha}/download`);
      expect(repaired.status).toBe(200);
      expect(sha256Hex(repaired.data)).toBe(resultSha);

      // 5. Autonomous host-agent lease enforcement when destination API process dies!
      const allocId = `lease-die-${randomUUID().slice(0, 8)}`;
      const prep = await haB!.driver.prepare({
        allocationId: allocId,
        reservationId: randomUUID(),
        leaseExpiresAt: Date.now() + 2500,
        image: pinnedImg,
        imageDigest: pinnedDigest,
        networkAccess: 'none',
        selfOrigin: false,
        command: ['sh', '-c', 'sleep 30'],
        arguments: [],
        inputs: [],
        cpuMillicores: 200,
        memoryBytes: 32 * 1024 ** 2,
        maxStorageBytes: 8 * 1024 ** 2,
        pidsLimit: 16,
        maxDurationSec: 40,
        maxLogBytes: 8192,
      });
      expect(prep.allocationId).toBe(allocId);
      const started = await haB!.driver.start(allocId);
      expect(started.state).toBe('running');
      expect(haB!.driver.activeCount()).toBeGreaterThanOrEqual(1);

      // Kill destination Node B API process cleanly — host-agent MUST autonomously terminate container on lease expiry!
      await terminateProc(nodeB!.proc);
      activeProcs.delete(nodeB!.proc);
      await eventually(async () => {
        expect(haB!.driver.activeCount()).toBe(0);
      }, 10_000, 200);

      // No cache or online provider remains to satisfy this request.
      for (const ha of [haA!, haB!]) {
        await rm(join(ha.storageRoot, 'cache', 'sha256', resultSha), { force: true });
      }
      const dl = await nodeA!.client.downloadRaw(`/api/v1/compute/workloads/${streamWl.body.id}/artifacts/${resultSha}/download`);
      expect(dl.status).toBe(200);
      expect(sha256Hex(dl.data)).toBe(resultSha);
      expect(dl.data.length).toBe(bigInput.length + 4);

      // Restart B & verify disabling sharing with reclaim revokes/blocks incoming sharing cleanly
      nodeB!.proc = await launchApiProcess(nodeB!.dbUrl, nodeB!.redisDbIndex, haB!, 'B', nodeB!.port);
      const turnOff = await nodeB!.client.put('/compute/sharing', { resourceSharingEnabled: false, drainAction: 'reclaim' });
      expect(turnOff.status).toBe(200);
      expect(turnOff.body.resourceSharingEnabled).toBe(false);
      expect(turnOff.body.appliedSharingRevision).toBe(turnOff.body.configRevision);
      expect(turnOff.body.sharingCleanupPending).toBe(false);
    },
    300_000,
  );
});
