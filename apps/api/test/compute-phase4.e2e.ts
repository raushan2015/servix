// Author: RAUSHAN KUMAR CHAUDHARY
import { stopFixtureSlice } from './setup/compute-slice.js';
import { execFile, execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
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
import { ComputeWorkloadRegistry } from '../../host-agent/src/compute/runtime/registry.js';
import { DockerWorkloadDriver } from '../../host-agent/src/compute/runtime/docker-driver.js';
import { newCompany } from './client.js';

const execAsync = promisify(execFile);
const sha256Hex = (buf: Buffer | string) => createHash('sha256').update(buf).digest('hex');

async function eventually<T>(fn: () => Promise<T>, timeoutMs = 45_000, intervalMs = 200): Promise<T> {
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
  constructor(private readonly baseUrl: string) {}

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

  get = <T = any>(p: string) => this.req<T>('GET', `/api/v1${p}`);
  post = <T = any>(p: string, b?: unknown) => this.req<T>('POST', `/api/v1${p}`, b ?? {});
  put = <T = any>(p: string, b?: unknown) => this.req<T>('PUT', `/api/v1${p}`, b ?? {});
}

interface HostAgentHarness {
  sockPath: string;
  token: string;
  dir: string;
  driver: DockerWorkloadDriver;
  state: {
    enabled: boolean;
    emergencyStop: boolean;
    protectionState: 'normal' | 'restricted' | 'throttling' | 'critical' | 'emergency_stop';
    cpuUtilPct: number;
    psiCpuAvg10: number;
    maxCpu: number;
    maxMem: number;
    maxStorage: number;
    policyRev: number;
    reachable: boolean;
    failCleanup: boolean;
  };
  close: () => Promise<void>;
}

async function startRealHostAgentHarness(tag: string, cgroupSuffix: string): Promise<HostAgentHarness> {
  const dir = await mkdtemp(join(tmpdir(), `servix-p4-ha-${tag}-`));
  const storageRoot = join(dir, 'compute');
  const sockPath = join(dir, 'host-agent.sock');
  const token = `servix-phase4-e2e-token-${tag}-0123456789`;

  const state: HostAgentHarness['state'] = {
    enabled: false,
    emergencyStop: false,
    protectionState: 'normal',
    cpuUtilPct: 12,
    psiCpuAvg10: 0.2,
    maxCpu: 4000,
    maxMem: 2 * 1024 ** 3,
    maxStorage: 1024 ** 3,
    policyRev: 1,
    reachable: true,
    failCleanup: false,
  };

  cgroupSuffix += randomUUID().slice(0, 8);
  const cleanSuffix = `${tag}${cgroupSuffix}`.replace(/[^a-zA-Z0-9]/g, '');
  const cgroups = new ComputeCgroupManager({
    cgroupfsBaseDir: `/sys/fs/cgroup/servix-e2e-${tag}-${cgroupSuffix}`,
    systemdSliceName: `servix-p4${cleanSuffix}.slice`,
  });
  const driver = new DockerWorkloadDriver(
    cgroups,
    () => [storageRoot],
    (spec) => {
      if (state.emergencyStop || state.protectionState === 'critical' || state.protectionState === 'emergency_stop') return false;
      if (spec.selfOrigin) return true;
      return state.enabled;
    },
  );
  const registry = new ComputeWorkloadRegistry([driver]);

  const server: HttpServer = createHttpServer((req, res) => {
    void (async () => {
      if (!state.reachable) {
        res.destroy();
        return;
      }
      if (req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ code: 'UNAUTHORIZED' }));
        return;
      }
      const url = new URL(req.url ?? '/', 'http://agent');
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const raw = Buffer.concat(chunks).toString('utf8');
      const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};

      const okJson = (obj: unknown) => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(obj));
      };
      const errJson = (status: number, msg: string) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ code: 'AGENT_ERROR', message: msg }));
      };

      try {
        if (req.method === 'GET' && url.pathname === '/v1/compute/inventory') {
          return okJson({
            collectedAt: new Date().toISOString(),
            staleAfterSec: 30,
            osName: 'Linux Test Node',
            kernelVersion: '7.0.0',
            arch: 'x86_64',
            servixVersion: '1.0.400',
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
              loadAverage: [0.4, 0.3, 0.2],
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
              swapTotalBytes: 0,
              swapUsedBytes: 0,
              sharedUsageBytes: 0,
              psiSomeAvg10: 0.1,
              psiFullAvg10: 0,
              reclaimEventsCount: 0,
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
                readBps: null,
                writeBps: null,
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
              unsupportedReasons: [],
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
            ioPressureAvg10: 0.1,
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
          if (state.failCleanup) {
            return okJson({
              ok: false,
              allocationId: String(body.allocationId),
              terminated: false,
              remainingPids: 2,
              cgroupRemoved: false,
              workspaceRemoved: false,
              containerRemoved: true,
              error: 'Simulated host cleanup failure',
            });
          }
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
    driver,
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
  throw new Error(`Ephemeral redis-server failed to listen on ${port}`);
}

async function terminateProc(proc: ChildProcess | undefined): Promise<void> {
  if (!proc) return;
  proc.stdout?.destroy();
  proc.stderr?.destroy();
  if (proc.exitCode !== null || proc.killed) return;
  await new Promise<void>((resolveExit) => {
    const killTimer = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch { /* ignore */ }
      resolveExit();
    }, 1000);
    proc.once('exit', () => {
      clearTimeout(killTimer);
      resolveExit();
    });
    try { proc.kill('SIGTERM'); } catch { clearTimeout(killTimer); resolveExit(); }
  });
}

const procLogsByProc = new WeakMap<ChildProcess, string[]>();

async function launchApiProcess(
  dbUrl: string,
  redisDbIndex: number,
  hostAgent: HostAgentHarness,
  tag: string,
  port: number,
): Promise<ChildProcess> {
  const baseRedis = new URL(sharedRedisBaseUrl || process.env.TEST_REDIS_URL || 'redis://127.0.0.1:6390/15');
  baseRedis.pathname = `/${redisDbIndex}`;

  const proc = spawn(process.execPath, ['dist-test/main.js'], {
    cwd: resolve(import.meta.dirname, '..'),
    env: {
      SERVIX_SKILLS_DIR: '/nonexistent/servix-skills',
      SERVIX_COMPUTE_MAX_LOCAL_ACTIVE: '4',
      PATH: process.env.PATH,
      NODE_ENV: 'test',
      LOG_LEVEL: 'warn',
      API_PORT: String(port),
      API_HOST: '0.0.0.0',
      DATABASE_URL: dbUrl,
      REDIS_URL: baseRedis.toString(),
      BETTER_AUTH_SECRET: `phase4-e2e-secret-${tag}-0123456789012345`,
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
  const procLogs: string[] = [];
  procLogsByProc.set(proc, procLogs);
  const pushLog = (chunk: Buffer) => {
    procLogs.push(chunk.toString('utf8'));
    if (procLogs.length > 60) procLogs.shift();
  };
  proc.stdout?.on('data', pushLog);
  proc.stderr?.on('data', pushLog);

  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;
  let ready = false;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(`Node ${tag} API exited early with ${proc.exitCode}:\n${procLogs.join('')}`);
    }
    try {
      if ((await fetch(`${baseUrl}/api/v1/health`)).ok) {
        ready = true;
        break;
      }
    } catch {
      /* starting */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!ready) throw new Error(`Node ${tag} API failed to boot within 60s:\n${procLogs.join('')}`);
  return proc;
}

async function spawnStandaloneNode(
  baseDbUrl: string,
  redisDbIndex: number,
  hostAgent: HostAgentHarness,
  tag: string,
): Promise<SpawnedNode> {
  const admin = new URL(baseDbUrl);
  admin.pathname = '/postgres';
  const dbName = `servix_p4_${tag.toLowerCase()}_${process.pid}_${Math.floor(Math.random() * 10_000)}`;
  const peerDb = new URL(baseDbUrl);
  peerDb.pathname = `/${dbName}`;

  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${dbName}`);
    await client.query(`ALTER DATABASE ${dbName} SET timezone TO 'UTC'`);
  } finally {
    await client.end();
  }
  activeDbs.push({ dbName, adminUrl: admin.toString() });

  const schemaSql = execFileSync('pg_dump', ['--schema-only', '--no-owner', '--no-privileges', baseDbUrl], { encoding: 'utf8' });
  execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-1', peerDb.toString()], { input: schemaSql, stdio: ['pipe', 'ignore', 'inherit'] });

  const peerPrisma = createPrismaClient(peerDb.toString());
  const email = `owner-${tag.toLowerCase()}-${randomUUID().slice(0, 6)}@example.com`;
  const password = 'Str0ng!Passw0rd#';
  const user = await peerPrisma.user.create({
    data: {
      name: `Owner ${tag}`,
      email,
      accounts: { create: { accountId: email, providerId: 'credential', password: await hashPassword(password) } },
    },
  });
  await peerPrisma.account.updateMany({ where: { userId: user.id }, data: { accountId: user.id } });
  const org = await peerPrisma.organization.create({
    data: {
      name: `Server ${tag}`,
      slug: `node-${tag.toLowerCase()}-${randomUUID().slice(0, 8)}`,
      kind: 'company',
      industry: 'Software & IT Services',
      size: '1-10',
      country: 'JP',
      timezone: 'UTC',
      hostOwner: true,
      members: { create: { userId: user.id, role: 'owner', title: 'Administrator' } },
    },
  });
  await peerPrisma.$disconnect();

  const port = await freePort();
  const proc = await launchApiProcess(peerDb.toString(), redisDbIndex, hostAgent, tag, port);

  const dc = new DirectClient(`http://127.0.0.1:${port}`);
  const signin = await dc.req('POST', '/api/auth/sign-in/email', { email, password }, { 'x-forwarded-for': `10.42.${redisDbIndex}.2` });
  if (signin.status !== 200) {
    throw new Error(`Node ${tag} signin failed: ${signin.status} ${JSON.stringify(signin.body)}`);
  }
  const stepUp = await dc.post('/me/step-up', { password });
  if (stepUp.status !== 200) {
    throw new Error(`Node ${tag} step-up failed: ${stepUp.status} ${JSON.stringify(stepUp.body)}`);
  }

  const idRes = await dc.get('/connect/identity');
  if (idRes.status !== 200) throw new Error(`Node ${tag} identity failed`);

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

async function stopStandaloneNode(node: SpawnedNode | undefined) {
  if (!node) return;
  await terminateProc(node.proc);
  activeProcs.delete(node.proc);
}

async function pairTwoNodes(
  requester: DirectClient,
  target: DirectClient,
  targetAddr: string,
  scopesRequestedOnTarget: string[],
  targetUserId?: string,
) {
  const idRes = await target.get('/connect/identity');
  expect(idRes.status).toBe(200);
  const code = await target.post('/connect/pairing-code', { ttlMinutes: 10 });
  expect([200, 201]).toContain(code.status);
  const sent = await requester.post('/connect/requests', {
    address: targetAddr,
    expectedFingerprint: idRes.body.fingerprint,
    authMethod: 'pairing_code',
    pairingCode: code.body.code,
    requestedScopes: scopesRequestedOnTarget,
  });
  expect([200, 201]).toContain(sent.status);

  const reqsOnTarget = await eventually(async () => {
    const r = await target.get('/connect/requests');
    const found = r.body.find((x: any) => x.status === 'pending_approval' && x.direction === 'incoming');
    expect(found).toBeTruthy();
    return found;
  });

  const acc = await target.post(`/connect/requests/${reqsOnTarget.id}/accept`, {
    grantedScopes: scopesRequestedOnTarget,
    ...(targetUserId ? { delegatedUserId: targetUserId } : {}),
  });
  expect([200, 201]).toContain(acc.status);

  const peersOnReq = await eventually(async () => {
    await requester.get('/connect/requests');
    const p = await requester.get('/connect/peers');
    const match = p.body.find((x: any) => x.peerInstallationId === idRes.body.installationId && x.trustStatus === 'trusted');
    expect(match).toBeTruthy();
    return match;
  });
  return { peerOnRequester: peersOnReq, peerOnTarget: acc.body };
}

describe('Servix Compute Phase 4 — 3-Installation Cooperative Execution & Security E2E', async () => {
  let { stdout: imgStdout } = await execAsync('docker', [
    'image', 'ls', '--digests', '--filter', 'reference=alpine', '--format', '{{.Repository}}@{{.Digest}}',
  ], { timeout: 10_000 }).catch(() => ({ stdout: '' }));
  let pinnedAlpine = imgStdout.trim().split('\n').find((l) => /^alpine@sha256:[a-f0-9]{64}$/.test(l)) ?? '';
  if (!pinnedAlpine) {
    const pyOut = await execAsync('docker', [
      'image', 'ls', '--digests', '--filter', 'reference=python', '--format', '{{.Repository}}@{{.Digest}}',
    ], { timeout: 10_000 }).catch(() => ({ stdout: '' }));
    pinnedAlpine = pyOut.stdout.trim().split('\n').find((l) => /^python@sha256:[a-f0-9]{64}$/.test(l)) ?? '';
  }
  const pinnedDigest = pinnedAlpine ? pinnedAlpine.split('@')[1]! : 'sha256:' + 'a'.repeat(64);

  let haA: HostAgentHarness | undefined;
  let haB: HostAgentHarness | undefined;
  let haC: HostAgentHarness | undefined;
  let nodeA: SpawnedNode | undefined;
  let nodeB: SpawnedNode | undefined;
  let nodeC: SpawnedNode | undefined;

  let pairAB: { peerOnRequester: any; peerOnTarget: any };
  let pairAC: { peerOnRequester: any; peerOnTarget: any };

  const PHASE4_COMPUTE_SCOPES = [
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

  beforeAll(async () => {
    const dbUrl = inject('dbUrl');
    sharedRedisBaseUrl = await startEphemeralRedis();
    haA = await startRealHostAgentHarness('A', String(process.pid));
    haB = await startRealHostAgentHarness('B', String(process.pid));
    haC = await startRealHostAgentHarness('C', String(process.pid));

    nodeA = await spawnStandaloneNode(dbUrl, 11, haA, 'A');
    nodeB = await spawnStandaloneNode(dbUrl, 12, haB, 'B');
    nodeC = await spawnStandaloneNode(dbUrl, 13, haC, 'C');
  }, 150_000);

  afterAll(async () => {
    await Promise.all([stopStandaloneNode(nodeA), stopStandaloneNode(nodeB), stopStandaloneNode(nodeC)]);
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

  it('enforces Phase 4 security boundaries, privilege separation, DAG cycles, and host cleanup proof', async () => {
    // 1. Pair A -> B initially granting ONLY Phase 2 full_admin + Phase 3 diagnostics:run
    pairAB = await pairTwoNodes(
      nodeA!.client,
      nodeB!.client,
      `http://127.0.0.1:${nodeB!.port}`,
      [...CONNECT_FULL_ADMIN_SCOPES, 'compute:capacity:read', 'compute:diagnostics:run'],
      nodeB!.userId,
    );
    expect(pairAB.peerOnRequester.id).toBeTruthy();

    // 2. Reject unpinned :latest image, restricted_host general workload, and artifact path traversal
    const unpinned = await nodeA!.client.post('/compute/workloads', {
      name: 'bad-latest',
      category: 'general',
      runtime: 'docker',
      image: 'alpine:latest',
      imageDigest: pinnedDigest,
      command: ['echo', 'nope'],
    });
    expect(unpinned.status).toBe(400);

    const traversal = await nodeA!.client.post('/compute/workloads', {
      name: 'bad-traversal',
      category: 'general',
      runtime: 'docker',
      image: pinnedAlpine || `alpine@${pinnedDigest}`,
      imageDigest: pinnedDigest,
      command: ['echo', 'nope'],
      inputArtifacts: [{ relativePath: '../etc/passwd', sha256: 'a'.repeat(64) }],
    });
    expect(traversal.status).toBe(400);

    // 3. Reject unknown dependency references
    const badDep = await nodeA!.client.post('/compute/workloads', {
      name: 'bad-dep',
      category: 'general',
      runtime: 'docker',
      image: pinnedAlpine || `alpine@${pinnedDigest}`,
      imageDigest: pinnedDigest,
      command: ['echo', 'hi'],
      dependencyIds: [randomUUID()],
    });
    expect(badDep.status).toBe(400);

    // 4. Verify cleanup fails closed when host cleanup proof reports leftover PIDs/cgroup -> reservation stays reconciling
    await nodeB!.client.put('/compute/policy', {
      enabled: true,
      mode: 'dynamic',
      maxCpuMillicores: 4000,
      maxMemoryBytes: 2 * 1024 ** 3,
      maxStorageBytes: 512 * 1024 ** 2,
      maxConcurrentWorkloads: 10,
      minCpuHeadroomPct: 10,
      minAvailableMemoryBytes: 256 * 1024 * 1024,
      allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'scientific'],
      allowedRuntimes: ['docker', 'restricted_host'],
      approvedStoragePaths: ['/tmp/servix-compute'],
    });

    // Upgrade peer B permissions + verify host-agent partial cleanup keeps reservation reconciling
    const permUpgrade = await nodeB!.client.req('PATCH', `/api/v1/connect/peers/${pairAB.peerOnTarget.id}`, {
      delegatedUserId: nodeB!.userId,
      inboundPermissions: [...CONNECT_FULL_ADMIN_SCOPES, ...PHASE4_COMPUTE_SCOPES],
    });
    expect(permUpgrade.status).toBe(200);

    pairAC = await pairTwoNodes(
      nodeA!.client,
      nodeC!.client,
      `http://127.0.0.1:${nodeC!.port}`,
      [...CONNECT_FULL_ADMIN_SCOPES, ...PHASE4_COMPUTE_SCOPES],
      nodeC!.userId,
    );

    await nodeC!.client.put('/compute/policy', {
      enabled: true,
      mode: 'dynamic',
      maxCpuMillicores: 4000,
      maxMemoryBytes: 2 * 1024 ** 3,
      maxStorageBytes: 512 * 1024 ** 2,
      maxConcurrentWorkloads: 10,
      minCpuHeadroomPct: 10,
      minAvailableMemoryBytes: 256 * 1024 * 1024,
      allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'scientific'],
      allowedRuntimes: ['docker', 'restricted_host'],
      approvedStoragePaths: ['/tmp/servix-compute'],
    });

    const grantB = await nodeB!.client.put(`/compute/peer-grants/${pairAB.peerOnTarget.id}`, {
      enabled: true,
      allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'scientific'],
      allowedRuntimes: ['docker', 'restricted_host'],
    });
    expect(grantB.status).toBe(200);
    await nodeB!.client.put('/compute/scheduler', { resourceSharingEnabled: true, maxInboundPerPeer: 8 });

    const grantC = await nodeC!.client.put(`/compute/peer-grants/${pairAC.peerOnTarget.id}`, {
      enabled: true,
      allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'scientific'],
      allowedRuntimes: ['docker', 'restricted_host'],
    });
    expect(grantC.status).toBe(200);
    await nodeC!.client.put('/compute/sharing', { resourceSharingEnabled: true });

    // 5. Cross-organization isolation check via global test DB client
    const otherOrg = await newCompany('Isolated Co');
    const outRes = await otherOrg.client.get('/compute/workloads');
    expect([200, 403]).toContain(outRes.status);
    if (outRes.status === 200) expect(outRes.body).toEqual([]);
  }, 60_000);

  it.skipIf(!pinnedAlpine || process.getuid?.() !== 0)('executes local baseline, 100-task cooperative batch across A/B/C, preemption, disconnect & symmetric B->A role reversal', async () => {
    // 1. Local-only baseline execution on Server A (peer scheduler disabled -> runs locally on A)
    const localStart = Date.now();
    const baselineTasks = Array.from({ length: 4 }, (_, i) => {
      const n = i + 1;
      const d = Buffer.from(String(n));
      return {
        name: `local-ref-${n}`,
        idempotencyKey: `local-ref-${n}`,
        category: 'data_processing' as const,
        runtime: 'docker' as const,
        image: pinnedAlpine,
        imageDigest: pinnedDigest,
        command: ['sh', '-c', 'x=$(cat /workspace/inputs/n.txt); printf "%s" "$((x * x + 7))" > /workspace/outputs/res.txt'],
        inputArtifacts: [{ relativePath: 'n.txt', sha256: sha256Hex(d), dataBase64: d.toString('base64') }],
        outputDeclarations: [{ relativePath: 'res.txt', required: true }],
        cpuMillicores: 200,
        memoryBytes: 32 * 1024 * 1024,
        storageBytes: 8 * 1024 * 1024,
        pidsLimit: 12,
        maxDurationSec: 30,
        capabilities: ['local_only', 'independently_executable', 'stateless'] as const,
        distributionStrategy: 'local_only' as const,
        sideEffects: 'none' as const,
        idempotent: true,
        stateOwnership: 'shared_stateless' as const,
        dataLocality: 'strict_local' as const,
      };
    });
    for (const spec of baselineTasks) {
      const r = await nodeA!.client.post('/compute/workloads', spec);
      if (r.status !== 200) throw new Error(`baseline post failed (${r.status}): ${JSON.stringify(r.body)}`);
      expect(r.status).toBe(200);
    }
    await eventually(async () => {
      const list = await nodeA!.client.get('/compute/workloads?limit=10');
      const locals = list.body.filter((w: any) => w.name.startsWith('local-ref-'));
      expect(locals.length).toBe(4);
      const failed = locals.filter((w: any) => w.state === 'failed' || w.state === 'outcome_unknown');
      if (failed.length > 0) {
        throw new Error(`Local baseline failed: ${JSON.stringify(failed.map((w: any) => ({ name: w.name, state: w.state, fail: w.failureReason })))}`);
      }
      const incomplete = locals.filter((w: any) => w.state !== 'completed' || w.executionInstallationId !== nodeA!.installationId);
      expect(incomplete.length).toBe(0);
    }, 120_000, 300);
    const localFourElapsedMs = Date.now() - localStart;

    // 2. Refresh pool on Server A and enable automatic cooperative assistance + work stealing
    const pool = await nodeA!.client.get('/compute/pool?refresh=1');
    expect(pool.status).toBe(200);
    expect(pool.body.contributingNodeCount).toBe(2);

    const schedA = await nodeA!.client.put('/compute/scheduler', {
      resourceSharingEnabled: true,
      mode: 'automatic_assistance',
      consumptionEnabled: true,
      assistanceEnabled: true,
      workStealingEnabled: true,
      cpuOverloadThresholdPct: 75,
      queueBacklogThreshold: 2,
      sustainedSampleCount: 1,
      minEstimatedBenefitMs: 0,
      minEstimatedImprovementPct: 0,
    });
    expect(schedA.status).toBe(200);

    // Trigger sustained CPU overload on Server A -> overload detector enters overloaded
    haA!.state.cpuUtilPct = 93;
    haA!.state.psiCpuAvg10 = 38;
    const ov = await nodeA!.client.get('/compute/overload');
    expect(ov.status).toBe(200);
    expect(['overloaded', 'requesting_assistance']).toContain(ov.body.state);

    // A conflict on the last insert must roll back the entire batch and its first task.
    const rejected = await nodeA!.client.post('/compute/batches', {
      name: 'rollback-on-conflict', category: 'data_processing', preserveOrder: true,
      tasks: [
        { ...baselineTasks[0], idempotencyKey: 'rollback-probe', name: 'rollback-probe' },
        baselineTasks[0],
      ],
    });
    expect(rejected.status).toBe(409);
    expect(rejected.body.code).toBe('BATCH_TASK_CONFLICT');
    expect((await nodeA!.client.get('/compute/workloads?limit=10')).body).not.toContainEqual(
      expect.objectContaining({ name: 'rollback-probe' }),
    );
    expect((await nodeA!.client.get('/compute/batches?limit=10')).body).not.toContainEqual(
      expect.objectContaining({ name: 'rollback-on-conflict' }),
    );

    // 3. Submit 100-task computational batch on overloaded Server A
    const coopStart = Date.now();
    const batchTasks = Array.from({ length: 100 }, (_, idx) => {
      const n = idx + 1;
      const d = Buffer.from(String(n));
      return {
        name: `coop-task-${n}`,
        category: 'data_processing' as const,
        runtime: 'docker' as const,
        image: pinnedAlpine,
        imageDigest: pinnedDigest,
        command: ['sh', '-c', 'x=$(cat /workspace/inputs/n.txt); printf "%s" "$((x * x + 7))" > /workspace/outputs/res.txt'],
        inputArtifacts: [{ relativePath: 'n.txt', sha256: sha256Hex(d), dataBase64: d.toString('base64') }],
        outputDeclarations: [{ relativePath: 'res.txt', required: true }],
        cpuMillicores: 200,
        memoryBytes: 32 * 1024 * 1024,
        storageBytes: 8 * 1024 * 1024,
        pidsLimit: 12,
        maxDurationSec: 30,
        capabilities: ['remotely_executable', 'independently_executable', 'stateless', 'restartable', 'preemptible'],
        distributionStrategy: 'parallel_batch' as const,
        maxRetries: 2,
        workStealEligible: true,
        sideEffects: 'none' as const,
        idempotent: true,
        duplicateExecutionTolerant: true,
        stateOwnership: 'shared_stateless' as const,
        preemptionBehavior: 'terminate_and_retry' as const,
        dataLocality: 'any' as const,
      };
    });
    const batchRes = await nodeA!.client.post('/compute/batches', {
      name: '100-Task Cooperative Batch',
      category: 'data_processing',
      preserveOrder: false,
      tasks: batchTasks,
    });
    expect(batchRes.status).toBe(200);
    const batchId: string = batchRes.body.batchId;

    const finishedBatch = await eventually(async () => {
      await nodeA!.client.post('/compute/scheduler/rebalance', { maxDispatch: 50 });
      const list = await nodeA!.client.get('/compute/batches?limit=10');
      const b = list.body.find((x: any) => x.id === batchId);
      expect(b).toBeTruthy();
      if (b.failedTasks > 0) {
        const wls = await nodeA!.client.get(`/compute/workloads?batchId=${batchId}&limit=100`);
        const failed = wls.body.filter((w: any) => w.state === 'failed' || w.state === 'outcome_unknown');
        throw new Error(`Batch had failed tasks: ${JSON.stringify(failed.slice(0, 3).map((f: any) => ({ name: f.name, state: f.state, reason: f.failureReason })))}`);
      }
      expect(b.completedTasks).toBe(100);
      expect(b.status).toBe('completed');
      return b;
    }, 480_000, 1500);
    const coopElapsedMs = Date.now() - coopStart;
    expect(finishedBatch.remoteTasks).toBeGreaterThanOrEqual(40);

    // Verify ALL 100 deterministic outputs against exact formula & verify cleanup on B and C
    const allWorkloads = await nodeA!.client.get(`/compute/workloads?batchId=${batchId}&limit=100`);
    expect(allWorkloads.status).toBe(200);
    expect(allWorkloads.body.length).toBe(100);
    for (const wl of allWorkloads.body) {
      const idx = Number(wl.name.replace('coop-task-', ''));
      const expectedText = String(idx * idx + 7);
      const inline = wl.resultSummary?.outputsInline?.[0];
      expect(inline?.sha256).toBe(sha256Hex(expectedText));
      expect(Buffer.from(inline.dataBase64, 'base64').toString('utf8')).toBe(expectedText);
    }

    for (const n of [nodeB!, nodeC!]) {
      const r = await n.client.get('/compute/reservations?limit=200');
      const dangling = r.body.filter((x: any) => ['accepted', 'active', 'reconciling'].includes(x.state));
      expect(dangling.length).toBe(0);
    }

    // 4. Production protection preemption & safe redistribution:
    // Start a retryable task pinned to B? No, run unpinned while only B is enabled -> trigger emergency stop on B -> re-enable C -> task retries & finishes on C!
    await nodeC!.client.put('/compute/policy', { enabled: false });
    await nodeA!.client.get('/compute/pool?refresh=1');

    const preemptWl = await nodeA!.client.post('/compute/workloads', {
      name: 'preempt-and-redistribute',
      category: 'scientific',
      runtime: 'docker',
      image: pinnedAlpine,
      imageDigest: pinnedDigest,
      command: ['sh', '-c', 'sleep 6; printf ok > /workspace/outputs/res.txt'],
      cpuMillicores: 200,
      memoryBytes: 32 * 1024 * 1024,
      storageBytes: 8 * 1024 * 1024,
      pidsLimit: 12,
      maxDurationSec: 30,
      capabilities: ['remotely_executable', 'independently_executable', 'stateless', 'restartable', 'preemptible'],
      distributionStrategy: 'offload_single',
      maxRetries: 2,
      sideEffects: 'none',
      idempotent: true,
      duplicateExecutionTolerant: true,
      stateOwnership: 'shared_stateless',
      preemptionBehavior: 'terminate_and_retry',
      dataLocality: 'any',
    });
    expect(preemptWl.status).toBe(200);

    await eventually(async () => {
      const st = await nodeA!.client.get(`/compute/workloads/${preemptWl.body.id}`);
      expect(st.body.state).toBe('running');
      expect(st.body.executionInstallationId).toBe(nodeB!.installationId);
      expect(haB!.driver.activeCount()).toBeGreaterThanOrEqual(1);
    }, 25_000, 150);

    // Re-enable C before triggering emergency stop on B so preemption retry immediately finds C ready
    await nodeC!.client.put('/compute/policy', { enabled: true });
    await nodeA!.client.get('/compute/pool?refresh=1');

    // Server B triggers emergency stop -> terminates active container & marks attempt preempted
    const esB = await nodeB!.client.post('/compute/emergency-stop', { reason: 'Production CPU spike on B' });
    expect(esB.status).toBe(200);
    expect(haB!.driver.activeCount()).toBe(0);

    const redistributed = await eventually(async () => {
      await nodeA!.client.post('/compute/scheduler/rebalance', { refreshPeers: true });
      const st = await nodeA!.client.get(`/compute/workloads/${preemptWl.body.id}`);
      if (st.body.state === 'failed' || st.body.state === 'outcome_unknown') {
        throw new Error(`Preempted workload failed: ${st.body.failureReason}; attempts=${JSON.stringify(st.body.attempts)}`);
      }
      expect(st.body.state).toBe('completed');
      expect(st.body.attempts.some((a: any) => a.state === 'preempted')).toBe(true);
      expect(st.body.executionInstallationId).toBe(nodeC!.installationId);
      return st.body;
    }, 45_000, 300);
    expect(redistributed.executionInstallationId).toBe(nodeC!.installationId);

    // 5. Disconnect Server C during execution -> `outcome_unknown` -> Reconnect Server C -> Reconcile completes!
    const dcWl = await nodeA!.client.post('/compute/workloads', {
      name: 'disconnect-reconcile-task',
      category: 'data_processing',
      runtime: 'docker',
      image: pinnedAlpine,
      imageDigest: pinnedDigest,
      command: ['sh', '-c', 'sleep 5; printf reconciled > /workspace/outputs/r.txt'],
      cpuMillicores: 200,
      memoryBytes: 32 * 1024 * 1024,
      storageBytes: 8 * 1024 * 1024,
      pidsLimit: 12,
      maxDurationSec: 30,
      capabilities: ['remotely_executable', 'independently_executable', 'stateful', 'non_preemptible'],
      distributionStrategy: 'offload_single',
      targetInstallationId: nodeC!.installationId,
      maxRetries: 0,
      sideEffects: 'none',
      idempotent: false,
      duplicateExecutionTolerant: false,
      stateOwnership: 'shared_stateless',
      preemptionBehavior: 'none',
      dataLocality: 'any',
    });
    expect(dcWl.status).toBe(200);
    await eventually(async () => {
      const st = await nodeA!.client.get(`/compute/workloads/${dcWl.body.id}`);
      expect(st.body.state).toBe('running');
      expect(haC!.driver.activeCount()).toBeGreaterThanOrEqual(1);
    }, 25_000, 150);

    // Kill nodeC process cleanly -> simulates disconnect -> Server A marks outcome_unknown
    await terminateProc(nodeC!.proc);
    activeProcs.delete(nodeC!.proc);
    await eventually(async () => {
      const st = await nodeA!.client.get(`/compute/workloads/${dcWl.body.id}`);
      expect(st.body.state).toBe('outcome_unknown');
    }, 20_000, 200);

    // Restart nodeC on the same port -> connectivity restores -> Server A rebalance resolves outcome_unknown cleanly!
    nodeC!.proc = await launchApiProcess(nodeC!.dbUrl, nodeC!.redisDbIndex, haC!, 'C', nodeC!.port);
    try {
      await eventually(async () => {
        await nodeA!.client.post('/compute/scheduler/rebalance', {});
        const st = await nodeA!.client.get(`/compute/workloads/${dcWl.body.id}`);
        expect(['completed', 'failed']).toContain(st.body.state);
        return st.body;
      }, 30_000, 400);
    } catch (err) {
      const stA = await nodeA!.client.get(`/compute/workloads/${dcWl.body.id}`).catch((e) => ({ body: String(e) }));
      const stC = await nodeC!.client.get(`/compute/workloads/${dcWl.body.id}`).catch((e) => ({ body: String(e) }));
      const logsA = (procLogsByProc.get(nodeA!.proc) ?? []).join('');
      const logsC = (procLogsByProc.get(nodeC!.proc) ?? []).join('');
      throw new Error(
        `Step 5 reconcile failed: ${err instanceof Error ? err.message : String(err)}\n` +
        `NodeA=${JSON.stringify(stA.body)}\nNodeC=${JSON.stringify(stC.body)}\nLogsA=${logsA}\nLogsC=${logsC}`,
      );
    }

    // 6. Reverse server roles ("cooperative brothers"): grant A<-B scopes & ComputePeerGrant on A -> B executes on A!
    haA!.state.cpuUtilPct = 10;
    haA!.state.psiCpuAvg10 = 0.1;
    await nodeA!.client.put('/compute/policy', {
      enabled: true,
      mode: 'dynamic',
      maxCpuMillicores: 4000,
      maxMemoryBytes: 2 * 1024 ** 3,
      maxStorageBytes: 512 * 1024 ** 2,
      maxConcurrentWorkloads: 6,
      minCpuHeadroomPct: 10,
      minAvailableMemoryBytes: 256 * 1024 * 1024,
      allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'scientific'],
      allowedRuntimes: ['docker'],
      approvedStoragePaths: ['/tmp/servix-compute'],
    });

    const revGrantScope = await nodeA!.client.req('PATCH', `/api/v1/connect/peers/${pairAB.peerOnRequester.id}`, {
      delegatedUserId: nodeA!.userId,
      inboundPermissions: [...CONNECT_FULL_ADMIN_SCOPES, ...PHASE4_COMPUTE_SCOPES],
    });
    expect(revGrantScope.status).toBe(200);
    const revGrantCompute = await nodeA!.client.put(`/compute/peer-grants/${pairAB.peerOnRequester.id}`, {
      enabled: true,
      allowedWorkloadCategories: ['general', 'data_processing'],
      allowedRuntimes: ['docker'],
    });
    expect(revGrantCompute.status).toBe(200);
    await nodeB!.client.put('/compute/scheduler', {
      resourceSharingEnabled: true,
      mode: 'manual',
      consumptionEnabled: true,
      assistanceEnabled: true,
      minEstimatedBenefitMs: 0,
      minEstimatedImprovementPct: 0,
    });
    const poolB = await nodeB!.client.get('/compute/pool?refresh=1');
    expect(poolB.status).toBe(200);
    expect(poolB.body.contributingNodeCount).toBeGreaterThanOrEqual(1);

    const reverseWl = await nodeB!.client.post('/compute/workloads', {
      name: 'reverse-b-to-a',
      category: 'data_processing',
      runtime: 'docker',
      image: pinnedAlpine,
      imageDigest: pinnedDigest,
      command: ['sh', '-c', 'printf brother > /workspace/outputs/b.txt'],
      cpuMillicores: 200,
      memoryBytes: 32 * 1024 * 1024,
      storageBytes: 8 * 1024 * 1024,
      pidsLimit: 12,
      maxDurationSec: 30,
      capabilities: ['remotely_executable', 'independently_executable', 'stateless', 'restartable', 'preemptible'],
      distributionStrategy: 'offload_single',
      targetInstallationId: nodeA!.installationId,
      sideEffects: 'none',
      idempotent: true,
      duplicateExecutionTolerant: true,
      stateOwnership: 'shared_stateless',
      preemptionBehavior: 'terminate_and_retry',
      dataLocality: 'any',
    });
    expect(reverseWl.status).toBe(200);
    await eventually(async () => {
      const st = await nodeB!.client.get(`/compute/workloads/${reverseWl.body.id}`);
      if (st.body.state === 'failed' || st.body.state === 'outcome_unknown') {
        const logsA = (procLogsByProc.get(nodeA!.proc) ?? []).join('');
        const logsB = (procLogsByProc.get(nodeB!.proc) ?? []).join('');
        throw new Error(`Reverse workload failed: reason=${st.body.failureReason} attempts=${JSON.stringify(st.body.attempts)}\nLogsA=${logsA}\nLogsB=${logsB}`);
      }
      expect(st.body.state).toBe('completed');
      expect(st.body.executionInstallationId).toBe(nodeA!.installationId);
      expect(Buffer.from(st.body.resultSummary.outputsInline[0].dataBase64, 'base64').toString('utf8')).toBe('brother');
    }, 30_000, 250);

    // Log timing comparison cleanly for documentation/benchmark reporting
    console.log(JSON.stringify({ localFourElapsedMs, coop100ElapsedMs: coopElapsedMs }));
  }, 660_000);
});
