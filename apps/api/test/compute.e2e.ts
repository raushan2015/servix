// Author: RAUSHAN KUMAR CHAUDHARY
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
import { hostCompany, newMember } from './client.js';

async function eventually<T>(fn: () => Promise<T>, timeoutMs = 10_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastErr: unknown;
  while (Date.now() < deadline) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 150));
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

  async req<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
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
  patch = <T = any>(p: string, b: unknown) => this.req<T>('PATCH', `/api/v1${p}`, b);
}

describe('Servix Compute Phase 3 — Two-Installation Integration & Security E2E', () => {
  let peer2DbName = '';
  let peer2AdminDbUrl = '';
  let peer2DbUrl = '';
  let peer2Port = 0;
  let peer2Proc: ChildProcess | undefined;
  let p1Owner: Awaited<ReturnType<typeof hostCompany>>;
  let peer2Owner: { client: DirectClient; email: string; password: string; orgId: string; userId: string };
  let peer2IdentityId = '';
  let peer1IdentityId = '';
  let peer1IdOnPeer2 = '';
  let peer2IdOnPeer1 = '';

  let agentDir = '';
  let agentSock = '';
  let agentServer: HttpServer | undefined;
  const agentToken = 'compute-e2e-host-agent-token-0123456789';
  let localPolicyEnabled = false;
  let localEmergencyStop = false;
  let localMaxCpu = 0;
  let localMaxMem = 0;
  let localPolicyRev = 1;

  beforeAll(async () => {
    // 1. Start lightweight test host-agent Unix socket verifying real cgroup capabilities & policy sync
    agentDir = await mkdtemp(join(tmpdir(), 'servix-compute-e2e-'));
    agentSock = join(agentDir, 'host-agent.sock');

    agentServer = createHttpServer((req, res) => {
      void (async () => {
        if (req.headers.authorization !== `Bearer ${agentToken}`) {
          res.writeHead(401, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ code: 'UNAUTHORIZED' }));
          return;
        }
        const url = new URL(req.url ?? '/', 'http://agent');
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const raw = Buffer.concat(chunks).toString('utf8');
        const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};

        const sendJson = (obj: unknown) => {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify(obj));
        };

        if (req.method === 'GET' && url.pathname === '/v1/compute/inventory') {
          return sendJson({
            collectedAt: new Date().toISOString(),
            staleAfterSec: 30,
            osName: 'Ubuntu 26.04 Test Host',
            kernelVersion: '7.0.0',
            arch: 'x64',
            servixVersion: '1.0.400',
            computeProtocolVersion: '1.0',
            cpu: {
              manufacturer: 'AMD',
              model: 'EPYC Test',
              arch: 'x64',
              physicalCores: 8,
              logicalProcessors: 16,
              effectiveMillicores: 16_000,
              existingQuotaMillicores: null,
              existingAffinityCpus: null,
              utilizationPct: 10,
              sharedUsageMillicores: 0,
              nonSharedDemandMillicores: 1_600,
              loadAverage: [0.3, 0.2, 0.2],
              temperatureC: 45,
              frequencyMhz: 3100,
              psiSomeAvg10: 0.1,
              psiFullAvg10: 0,
            },
            memory: {
              totalBytes: 32 * 1024 ** 3,
              availableBytes: 26 * 1024 ** 3,
              usedBytes: 6 * 1024 ** 3,
              existingLimitBytes: null,
              swapTotalBytes: 4 * 1024 ** 3,
              swapUsedBytes: 0,
              sharedUsageBytes: 0,
              psiSomeAvg10: 0.1,
              psiFullAvg10: 0,
              reclaimEventsCount: 0,
            },
            storagePools: [
              {
                id: 'ext4:259:1',
                mountPoint: '/',
                device: '/dev/nvme0n1p1',
                fsId: '259:1',
                fsType: 'ext4',
                diskKind: 'nvme',
                totalBytes: 200 * 1024 ** 3,
                availableBytes: 150 * 1024 ** 3,
                usedBytes: 50 * 1024 ** 3,
                sharedUsageBytes: 0,
                readBps: null,
                writeBps: null,
                quotaSupported: false,
                quotaMechanism: null,
                approved: true,
              },
            ],
            gpus: [],
            network: {
              iface: 'eth0',
              linkSpeedMbps: 10_000,
              rxBps: 1000,
              txBps: 1000,
              utilizationPct: 0.1,
              bandwidthEnforcementSupported: false,
            },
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
              kvmAvailable: true,
              libvirtAvailable: true,
              incusAvailable: false,
              unsupportedReasons: ['network_bandwidth_enforcement_not_enabled'],
            },
            telemetryComplete: true,
            missingMetrics: [],
          });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/sharing/sync') {
          return sendJson({ resourceSharingEnabled: body.resourceSharingEnabled, configRevision: body.configRevision });
        }
        if (req.method === 'POST' && url.pathname === '/v1/compute/policy/sync') {
          localPolicyEnabled = Boolean(body.enabled);
          localEmergencyStop = Boolean(body.emergencyStopActive);
          localMaxCpu = Number(body.maxCpuMillicores ?? 0);
          localMaxMem = Number(body.maxMemoryBytes ?? 0);
          localPolicyRev = Number(body.policyRevision ?? 1);
          return sendJson({
            appliedRevision: localPolicyRev,
            verified: true,
            appliedAt: new Date().toISOString(),
            hierarchyPath: 'servix-compute.slice',
            cpuQuotaMillicores: localPolicyEnabled ? localMaxCpu : 0,
            cpuWeight: 50,
            memoryHighBytes: localPolicyEnabled ? Math.floor(localMaxMem * 0.85) : 0,
            memoryMaxBytes: localPolicyEnabled ? localMaxMem : 0,
            memorySwapMaxBytes: 0,
            diskReadBps: null,
            diskWriteBps: null,
            pidsMax: Number(body.maxPids ?? 64),
            unsupportedControls: [],
            error: null,
          });
        }

        if (req.method === 'GET' && url.pathname === '/v1/compute/protection') {
          return sendJson({
            state: localEmergencyStop ? 'emergency_stop' : localPolicyEnabled ? 'normal' : 'disabled',
            evaluatedAt: new Date().toISOString(),
            autonomousMode: true,
            productionCpuPct: 10,
            sharedCpuMillicores: 0,
            currentSharedCpuBudgetMillicores: localPolicyEnabled && !localEmergencyStop ? localMaxCpu : 0,
            productionMemoryAvailableBytes: 26 * 1024 ** 3,
            sharedMemoryCurrentBytes: 0,
            currentSharedMemoryBudgetBytes: localPolicyEnabled && !localEmergencyStop ? localMaxMem : 0,
            cpuPressureAvg10: 0.1,
            memoryPressureAvg10: 0.1,
            ioPressureAvg10: 0.1,
            criticalServicesHealthy: true,
            unhealthyServices: [],
            activeDiagnosticCount: 0,
            throttleActive: false,
            emergencyStopActive: localEmergencyStop,
            recoveringUntil: null,
            oomEventsObserved: 0,
            lastAppliedEnforcement: null,
            recentEvents: [],
          });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/emergency-stop') {
          localEmergencyStop = true;
          localPolicyEnabled = false;
          return sendJson({ terminatedCount: 0 });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/emergency-stop/clear') {
          localEmergencyStop = false;
          return sendJson({ ok: true });
        }

        if (req.method === 'POST' && url.pathname === '/v1/compute/diagnostics/run') {
          return sendJson({
            allocationId: body.allocationId,
            status: 'passed',
            cleanupStatus: 'verified',
            cgroupPath: `/sys/fs/cgroup/servix.slice/servix-compute.slice/servix-compute-e2e.scope`,
            systemdUnit: 'servix-compute-e2e.scope',
            containerId: null,
            tempDir: `${agentDir}/alloc`,
            executionIdentity: 'uid:65534:65534',
            appliedLimits: {
              cpuMillicores: body.cpuMillicores,
              memoryHighBytes: Math.floor(Number(body.memoryBytes) * 0.8),
              memoryMaxBytes: body.memoryBytes,
              memorySwapMaxBytes: 0,
              pidsMax: body.pidsLimit,
              diskReadBps: null,
              diskWriteBps: null,
            },
            measurements: {
              wallDurationMs: 2100,
              effectiveCpuMillicores: Math.min(Number(body.cpuMillicores), 480),
              cpuNrThrottled: 12,
            },
            expectedBehavior: 'CPU bounded within quota',
            logs: ['Executed bounded diagnostic in cgroup v2 scope', 'Cleanup verified'],
            errorMessage: null,
          });
        }

        return sendJson({ ok: true });
      })();
    });
    await new Promise<void>((r) => agentServer!.listen(agentSock, r));

    // 2. Spin up independent Peer 2 API + PostgreSQL DB
    const baseDb = new URL(inject('dbUrl'));
    peer2DbName = `${baseDb.pathname.slice(1)}_compute_peer2`;
    const adminUrl = new URL(baseDb.toString());
    adminUrl.pathname = '/postgres';
    peer2AdminDbUrl = adminUrl.toString();

    const db2 = new URL(baseDb.toString());
    db2.pathname = `/${peer2DbName}`;
    peer2DbUrl = db2.toString();

    const adminClient = new pg.Client({ connectionString: peer2AdminDbUrl });
    await adminClient.connect();
    try {
      await adminClient.query(`DROP DATABASE IF EXISTS ${peer2DbName} WITH (FORCE)`);
      await adminClient.query(`CREATE DATABASE ${peer2DbName}`);
      await adminClient.query(`ALTER DATABASE ${peer2DbName} SET timezone TO 'UTC'`);
    } finally {
      await adminClient.end();
    }

    execFileSync(
      'bash',
      ['-c', 'set -o pipefail; pg_dump --schema-only --no-owner --no-acl "$SRC_DB" | psql -1 -v ON_ERROR_STOP=1 -q "$DST_DB"'],
      {
        env: { ...process.env, SRC_DB: baseDb.toString(), DST_DB: peer2DbUrl },
        stdio: 'ignore',
      },
    );

    const prisma2 = createPrismaClient(peer2DbUrl);
    const email = `compute-p2-${randomUUID().slice(0, 8)}@example.com`;
    const password = 'Str0ng!ComputeP2#';
    const user = await prisma2.user.create({
      data: {
        name: 'Production Owner',
        email,
        accounts: {
          create: {
            accountId: email,
            providerId: 'credential',
            password: await hashPassword(password),
          },
        },
      },
    });
    await prisma2.account.updateMany({ where: { userId: user.id }, data: { accountId: user.id } });
    const org = await prisma2.organization.create({
      data: {
        name: 'Production Server Org',
        slug: `comp-prod-${randomUUID().slice(0, 8)}`,
        kind: 'company',
        industry: 'Software & IT Services',
        size: '1-10',
        country: 'JP',
        timezone: 'Asia/Tokyo',
        hostOwner: true,
        members: { create: { userId: user.id, role: 'owner', title: 'Administrator' } },
      },
    });
    await prisma2.$disconnect();

    peer2Port = await freePort();
    peer2Proc = spawn(process.execPath, ['--trace-deprecation', 'dist-test/main.js'], {
      cwd: resolve(import.meta.dirname, '..'),
      env: {
        SERVIX_SKILLS_DIR: '/nonexistent/servix-skills',
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        LOG_LEVEL: 'warn',
        API_PORT: String(peer2Port),
        DATABASE_URL: peer2DbUrl,
        REDIS_URL: (process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6390/15').replace(/\/\d+$/, '/14'),
        BETTER_AUTH_SECRET: 'compute-peer2-secret-compute-peer2-secret',
        BETTER_AUTH_URL: 'http://localhost:3210',
        WEB_URL: 'http://localhost:3210',
        WEB_PORT: '3210',
        API_RATE_LIMIT_PER_MIN: '100000',
        HOST_AGENT_SOCKET: agentSock,
        HOST_AGENT_TOKEN: agentToken,
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    });

    let peer2Ready = false;
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      try {
        if ((await fetch(`http://127.0.0.1:${peer2Port}/api/v1/health`)).ok) {
          peer2Ready = true;
          break;
        }
      } catch {
        /* wait */
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!peer2Ready) {
      throw new Error(`Peer 2 API on port ${peer2Port} did not become healthy within 30s`);
    }

    const dc = new DirectClient(`http://127.0.0.1:${peer2Port}`);
    const signInRes = await dc.req('POST', '/api/auth/sign-in/email', { email, password }, { 'x-forwarded-for': '10.10.10.2' });
    if (signInRes.status !== 200) {
      throw new Error(`Peer 2 owner sign-in failed: ${signInRes.status} ${JSON.stringify(signInRes.body)}`);
    }
    peer2Owner = { client: dc, email, password, orgId: org.id, userId: user.id };
  }, 180_000);

  afterAll(async () => {
    if (peer2Proc) {
      await new Promise<void>((resolveExit) => {
        if (peer2Proc!.exitCode !== null || peer2Proc!.killed) {
          resolveExit();
          return;
        }
        const timer = setTimeout(() => {
          peer2Proc?.kill('SIGKILL');
          resolveExit();
        }, 5000);
        peer2Proc!.once('exit', () => {
          clearTimeout(timer);
          resolveExit();
        });
        peer2Proc!.kill('SIGTERM');
      });
    }
    agentServer?.closeAllConnections?.();
    agentServer?.close();
    if (agentDir) await rm(agentDir, { recursive: true, force: true }).catch(() => undefined);
    if (peer2AdminDbUrl && peer2DbName) {
      const adminClient = new pg.Client({ connectionString: peer2AdminDbUrl });
      await adminClient.connect();
      try {
        await adminClient.query(`DROP DATABASE IF EXISTS ${peer2DbName} WITH (FORCE)`).catch(async () => {
          await adminClient.query(`DROP DATABASE IF EXISTS ${peer2DbName}`).catch(() => undefined);
        });
      } finally {
        await adminClient.end();
      }
    }
  }, 60_000);

  it('pairs two independent servers and enforces disabled-by-default & Phase 2 full_admin Compute isolation', async () => {
    p1Owner = await hostCompany();
    const p1Viewer = await newMember(p1Owner.orgId, 'viewer');

    // Step-up on both servers
    await p1Owner.client.post('/me/step-up', { password: p1Owner.password });
    await peer2Owner.client.post('/me/step-up', { password: peer2Owner.password });

    const id1 = await p1Owner.client.get('/connect/identity');
    const id2 = await peer2Owner.client.get('/connect/identity');
    peer1IdentityId = id1.body.installationId;
    peer2IdentityId = id2.body.installationId;

    await peer2Owner.client.patch('/connect/identity', { displayName: 'Prod Node 2', roleLabel: 'production' });

    // Pairing via out-of-band pairing code
    const codeRes = await peer2Owner.client.post('/connect/pairing-code', {});
    const reqRes = await p1Owner.client.post('/connect/requests', {
      address: `http://127.0.0.1:${peer2Port}`,
      expectedFingerprint: id2.body.fingerprint,
      authMethod: 'pairing_code',
      pairingCode: codeRes.body.code,
      requestedScopes: ['monitoring:read'],
    });
    expect(reqRes.status).toBe(201);

    await eventually(async () => {
      const incoming = await peer2Owner.client.get('/connect/requests');
      const hit = (incoming.body as Array<{ id: string; direction: string; status: string }>).find(
        (r) => r.direction === 'incoming' && r.status === 'pending_approval',
      );
      expect(hit).toBeTruthy();
      const acc = await peer2Owner.client.post(`/connect/requests/${hit!.id}/accept`, {
        grantedScopes: ['monitoring:read'],
      });
      expect(acc.status).toBe(200);
    });

    await eventually(async () => {
      await p1Owner.client.get('/connect/requests');
      const peers1 = await p1Owner.client.get('/connect/peers');
      const peers2 = await peer2Owner.client.get('/connect/peers');
      const p2 = peers1.body.find((p: { peerInstallationId: string }) => p.peerInstallationId === peer2IdentityId);
      const p1 = peers2.body.find((p: { peerInstallationId: string }) => p.peerInstallationId === peer1IdentityId);
      expect(p2).toBeTruthy();
      expect(p1).toBeTruthy();
      peer2IdOnPeer1 = p2.id;
      peer1IdOnPeer2 = p1.id;
    });

    // 1. Contribution disabled by default on Peer 2
    const p2PolicyDefault = await peer2Owner.client.get('/compute/policy');
    expect(p2PolicyDefault.status).toBe(200);
    expect(p2PolicyDefault.body.policy.enabled).toBe(false);
    expect(p2PolicyDefault.body.policy.criticalServices).toEqual(['servix-api', 'servix-agent']);
    expect(p2PolicyDefault.body.capacity.eligibleCpuMillicores).toBe(0);

    // 2. Viewer cannot mutate policy
    const viewerPut = await p1Viewer.client.req('PUT', '/api/v1/compute/policy', { enabled: true });
    expect(viewerPut.status).toBe(403);

    // 3. Grant Phase 2 full_admin — must NOT grant any compute:* scopes!
    const permReq = await p1Owner.client.post(`/connect/peers/${peer2IdOnPeer1}/permission-requests`, {
      accessLevel: 'full_admin',
      requestedScopes: [...CONNECT_FULL_ADMIN_SCOPES],
      reason: 'Phase 2 admin check',
    });
    expect(permReq.status).toBe(201);

    await eventually(async () => {
      const p2Reqs = await peer2Owner.client.get('/connect/permission-requests');
      const incomingPerm = p2Reqs.body.find((r: { direction: string; status: string }) => r.direction === 'incoming' && r.status === 'pending_approval');
      expect(incomingPerm).toBeTruthy();
      expect(incomingPerm.requestedScopes.some((s: string) => s.startsWith('compute:'))).toBe(false);
      await peer2Owner.client.post(`/connect/permission-requests/${incomingPerm.id}/decide`, {
        decision: 'approve',
        delegatedUserId: peer2Owner.userId,
      });
    });

    // Attempt remote Compute policy read via Phase 2 operation dispatcher without Compute scope -> must be denied!
    const deniedRemote = await p1Owner.client.post(`/connect/peers/${peer2IdOnPeer1}/operations/get.compute.policy`, {
      operationUuid: randomUUID(),
    });
    expect(deniedRemote.status).toBe(403);
  }, 40_000);

  it('enables policy on Server 2, exchanges authenticated capacity, prevents double reservation, verifies production confirmation, and enforces emergency stop + revocation', async () => {
    await p1Owner.client.post('/me/step-up', { password: p1Owner.password });
    await peer2Owner.client.post('/me/step-up', { password: peer2Owner.password });

    // Enable contribution on Peer 2 (16000m effective, 1600m used, 25% headroom -> max 6000m, 4GiB RAM)
    const upd = await peer2Owner.client.put('/compute/policy', {
      enabled: true,
      mode: 'dynamic',
      maxCpuMillicores: 6_000,
      maxMemoryBytes: 4 * 1024 ** 3,
      maxStorageBytes: 20 * 1024 ** 3,
      minCpuHeadroomPct: 25,
      minAvailableMemoryBytes: 1024 ** 3,
      maxConcurrentWorkloads: 4,
      approvedStoragePaths: ['/var/lib/servix-compute'],
    });
    expect(upd.status).toBe(200);
    expect(upd.body.enabled).toBe(true);
    expect(upd.body.enforcementStatus.verified).toBe(true);

    // Authorize Peer 1 with explicit Compute scopes AND ComputePeerGrant on Peer 2
    const grantRes = await peer2Owner.client.put(`/compute/peer-grants/${peer1IdOnPeer2}`, {
      enabled: true,
      maxCpuMillicores: 6_000,
      maxMemoryBytes: 4 * 1024 ** 3,
      allowedWorkloadCategories: ['diagnostic'],
      allowedRuntimes: ['restricted_host'],
    });
    if (grantRes.status !== 200) {
      throw new Error(`grantRes failed status=${grantRes.status} peer1IdOnPeer2=${peer1IdOnPeer2} body=${JSON.stringify(grantRes.body)}`);
    }
    expect(grantRes.status).toBe(200);

    // Grant Compute scopes on Peer 2 to Peer 1
    const peerUpdate = await peer2Owner.client.patch(`/connect/peers/${peer1IdOnPeer2}`, {
      inboundPermissions: [
        'monitoring:read',
        'compute:inventory:read',
        'compute:capacity:read',
        'compute:policy:read',
        'compute:reservations:read',
        'compute:diagnostics:run',
        'compute:protection:read',
        'compute:emergency:stop',
      ],
      delegatedUserId: peer2Owner.userId,
    });
    expect(peerUpdate.status).toBe(200);

    // Sync peer health & permissions on Peer 1 so outboundPermissions reflect Peer 2's Compute grant
    const checkRes = await p1Owner.client.post(`/connect/peers/${peer2IdOnPeer1}/reconnect`, {});
    expect(checkRes.status).toBe(200);

    // Sync pool on Server 1 before enabling master Resource Sharing -> eligibleCpuMillicores must be 0
    const poolDisabled = await p1Owner.client.get('/compute/pool?refresh=1');
    expect(poolDisabled.status).toBe(200);
    const p2NodeDisabled = poolDisabled.body.nodes.find((n: { installationId: string }) => n.installationId === peer2IdentityId);
    expect(p2NodeDisabled).toBeTruthy();
    expect(p2NodeDisabled.capacity.eligibleCpuMillicores).toBe(0);

    // Enable Resource Sharing master switch on Peer 2 (explicit admin action) -> sees 6000m eligible CPU
    const shareEnable = await peer2Owner.client.put('/compute/sharing', { resourceSharingEnabled: true });
    expect(shareEnable.status).toBe(200);
    expect(shareEnable.body.resourceSharingEnabled).toBe(true);

    // Sync pool on Server 1 -> sees Prod Node 2 with 6000m eligible CPU
    const poolRes = await p1Owner.client.get('/compute/pool?refresh=1');
    expect(poolRes.status).toBe(200);
    const p2Node = poolRes.body.nodes.find((n: { installationId: string }) => n.installationId === peer2IdentityId);
    expect(p2Node).toBeTruthy();
    expect(p2Node.connectionState).toBe('online');
    expect(p2Node.capacity.eligibleCpuMillicores).toBe(6_000);

    // Concurrent reservation contention test on Peer 2 (two simultaneous 4000m claims against 6000m eligible!)
    const rReq = (key: string) =>
      peer2Owner.client.post('/compute/reservations', {
        idempotencyKey: key,
        workloadCategory: 'diagnostic',
        runtime: 'restricted_host',
        cpuMillicores: 4_000,
        memoryBytes: 512 * 1024 * 1024,
        storageBytes: 64 * 1024 * 1024,
        pidsLimit: 16,
        leaseSeconds: 60,
      });

    // Hold only this fixture's policy row. A timeout must not leave an accepted reservation.
    const blocker = new pg.Client({ connectionString: peer2DbUrl });
    const blockedKey = 'locked-' + randomUUID();
    await blocker.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query('SELECT id FROM compute_contribution_policy WHERE "organizationId" = $1 FOR UPDATE', [peer2Owner.orgId]);
      const blocked = await rReq(blockedKey);
      expect(blocked.status).toBe(409);
      expect(blocked.body.code).toBe('RESERVATION_CONTENTION');
      expect((await blocker.query('SELECT id FROM compute_reservation WHERE "idempotencyKey" = $1', [blockedKey])).rowCount).toBe(0);
    } finally {
      await blocker.query('ROLLBACK');
      await blocker.end();
    }

    const [resA, resB] = await Promise.all([rReq(`conc-a-${randomUUID()}`), rReq(`conc-b-${randomUUID()}`)]);
    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const acceptedResv = resA.status === 200 ? resA.body : resB.body;

    // Idempotent replay with same key returns same reservation
    const replay = await peer2Owner.client.post('/compute/reservations', {
      idempotencyKey: acceptedResv.idempotencyKey,
      workloadCategory: 'diagnostic',
      runtime: 'restricted_host',
      cpuMillicores: 4_000,
      memoryBytes: 512 * 1024 * 1024,
      storageBytes: 64 * 1024 * 1024,
      pidsLimit: 16,
      leaseSeconds: 60,
    });
    expect(replay.status).toBe(200);
    expect(replay.body.id).toBe(acceptedResv.id);

    const conflicting = await peer2Owner.client.post('/compute/reservations', {
      idempotencyKey: acceptedResv.idempotencyKey, workloadCategory: 'diagnostic', runtime: 'restricted_host',
      cpuMillicores: 500, memoryBytes: 512 * 1024 * 1024, storageBytes: 64 * 1024 * 1024,
      pidsLimit: 16, leaseSeconds: 60,
    });
    expect(conflicting.status).toBe(409);

    // Renew & release reservation
    const renew = await peer2Owner.client.post(`/compute/reservations/${acceptedResv.id}/renew`, { leaseSeconds: 120 });
    expect(renew.status).toBe(200);
    const release = await peer2Owner.client.post(`/compute/reservations/${acceptedResv.id}/release`, {});
    expect(release.status).toBe(200);
    expect(release.body.state).toBe('released');

    // Production confirmation gate on Peer 2 (roleLabel === 'production')
    const unconfirmedDiag = await peer2Owner.client.post('/compute/diagnostics/run', {
      template: 'cpu_quota_verify',
      runtime: 'restricted_host',
      cpuMillicores: 500,
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 64 * 1024 * 1024,
      pidsLimit: 16,
      durationSec: 3,
      confirmProductionExecution: false,
    });
    expect(unconfirmedDiag.status).toBe(400);

    const confirmedDiag = await peer2Owner.client.post('/compute/diagnostics/run', {
      template: 'cpu_quota_verify',
      runtime: 'restricted_host',
      cpuMillicores: 500,
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 64 * 1024 * 1024,
      pidsLimit: 16,
      durationSec: 3,
      confirmProductionExecution: true,
    });
    expect(confirmedDiag.status).toBe(200);
    expect(confirmedDiag.body.status).toBe('passed');
    expect(confirmedDiag.body.cleanupStatus).toBe('verified');

    const reservations = await peer2Owner.client.get('/compute/reservations');
    expect(reservations.status).toBe(200);
    expect(reservations.body).toContainEqual(expect.objectContaining({
      id: confirmedDiag.body.reservationId, state: 'released', completion: 'job',
    }));
    const unused = reservations.body.find((r: { id: string }) => r.id === acceptedResv.id);
    expect(unused.state).toBe('released');
    expect(unused.completion).toBeUndefined();

    // Emergency stop blocks new reservations and cannot re-enable without explicit clear
    const estop = await peer2Owner.client.post('/compute/emergency-stop', { reason: 'E2E emergency test' });
    expect(estop.status).toBe(200);
    expect(estop.body.policy.emergencyStopActive).toBe(true);

    const reEnableBlocked = await peer2Owner.client.put('/compute/policy', { enabled: true });
    expect(reEnableBlocked.status).toBe(409);

    const resvBlocked = await peer2Owner.client.post('/compute/reservations', {
      idempotencyKey: `blocked-${randomUUID()}`,
      cpuMillicores: 500,
      memoryBytes: 64 * 1024 * 1024,
      pidsLimit: 8,
    });
    expect(resvBlocked.status).toBe(409);

    const cleared = await peer2Owner.client.post('/compute/emergency-stop/clear', {});
    expect(cleared.status).toBe(200);
    expect(cleared.body.emergencyStopActive).toBe(false);

    // Model one held and one executing inbound allocation across trust revocation.
    const db = createPrismaClient(peer2DbUrl);
    const ids = [randomUUID(), randomUUID()];
    try {
      for (const [index, id] of ids.entries()) {
        await db.computeReservation.create({ data: {
          id, organizationId: peer2Owner.orgId, idempotencyKey: id, requestingInstallationId: peer1IdentityId,
          destinationInstallationId: peer2IdentityId, state: index ? 'active' : 'accepted',
          cpuMillicores: 50, memoryBytes: 16n * 1024n ** 2n, expiresAt: new Date(Date.now() + 60000),
        } });
      }
      expect((await peer2Owner.client.post(`/connect/peers/${peer1IdOnPeer2}/revoke`, {})).status).toBe(200);
      expect((await db.computePeerGrant.findUniqueOrThrow({ where: { peerId: peer1IdOnPeer2 } })).enabled).toBe(false);
      expect((await db.computeReservation.findUniqueOrThrow({ where: { id: ids[0]! } })).state).toBe('revoked');
      expect((await db.computeReservation.findUniqueOrThrow({ where: { id: ids[1]! } })).state).toBe('reconciling');
    } finally {
      await db.$disconnect();
    }
    const afterRevoke = await p1Owner.client.post(`/connect/peers/${peer2IdOnPeer1}/operations/get.compute.policy`, {
      operationUuid: randomUUID(),
    });
    expect(afterRevoke.status).toBe(403);
  }, 40_000);

  it('does not log a second placement when another scheduler claims the queued job first', async () => {
    const db = createPrismaClient(peer2DbUrl);
    const lock = new pg.Client({ connectionString: peer2DbUrl });
    await lock.connect();
    try {
      const { installationId } = (await peer2Owner.client.get('/connect/identity')).body;
      const job = await db.computeWorkload.create({
        data: {
          organizationId: peer2Owner.orgId, ownerUserId: peer2Owner.userId, originInstallationId: installationId,
          name: 'Concurrent scheduling', idempotencyKey: randomUUID(), state: 'queued', runtime: 'docker',
          image: 'node:24-alpine', imageDigest: 'sha256:' + 'a'.repeat(64), cpuMillicores: 100, memoryBytes: 64n * 1024n ** 2n,
        },
      });
      // The scheduler can still read the queued version while the winner holds its uncommitted claim.
      await lock.query('BEGIN');
      await lock.query('UPDATE compute_workload SET state = $1, "claimVersion" = 1 WHERE id = $2', ['scheduling', job.id]);
      const rebalance = peer2Owner.client.post('/compute/scheduler/rebalance');
      await eventually(async () => {
        // pg_stat_activity can cache a snapshot taken before the scheduler opens its connection.
        const { rows } = await lock.query('SELECT 1 FROM pg_locks WHERE transactionid = pg_current_xact_id()::xid AND NOT granted');
        expect(rows.length).toBeGreaterThan(0);
      });
      await lock.query('COMMIT');
      const result = await rebalance;
      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({ dispatchedLocal: 0, dispatchedRemote: 0 });
      expect(await db.computeSchedulingDecision.count({ where: { workloadId: job.id } })).toBe(0);
    } finally {
      await lock.end();
      await db.$disconnect();
    }
  });
});
