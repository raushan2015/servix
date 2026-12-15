// Author: RAUSHAN KUMAR CHAUDHARY
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { createPrismaClient } from '@servix/database';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, inject } from 'vitest';
import { Client, hostCompany, newMember, settle, sql } from './client.js';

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
  patch = <T = any>(p: string, b: unknown) => this.req<T>('PATCH', `/api/v1${p}`, b);
}

describe('Servix Connect e2e', () => {
  let peer2DbName = '';
  let peer2AdminDbUrl = '';
  let peer2DbUrl = '';
  let peer2Port = 0;
  let peer2Proc: ChildProcess | undefined;
  let peer2Owner: { client: DirectClient; email: string; password: string; orgId: string };

  beforeAll(async () => {
    const baseDb = new URL(inject('dbUrl'));
    peer2DbName = `${baseDb.pathname.slice(1)}_peer2`;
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

    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
      cwd: resolve(import.meta.dirname, '../../../packages/database'),
      env: { ...process.env, DATABASE_URL: peer2DbUrl, HOST_AGENT_TOKEN: '' },
      stdio: 'ignore',
    });

    const prisma2 = createPrismaClient(peer2DbUrl);
    const email = `peer2-owner-${randomUUID().slice(0, 8)}@example.com`;
    const password = 'Str0ng!Peer2Pass#';
    const user = await prisma2.user.create({
      data: {
        name: 'Peer2 Owner',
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
        name: 'Production Rack',
        slug: `prod-${randomUUID().slice(0, 8)}`,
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
    const baseRedis = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6391/15';
    const redis2 = baseRedis.replace(/\/\d+$/, '/14');

    peer2Proc = spawn(process.execPath, ['dist-test/main.js'], {
      cwd: resolve(import.meta.dirname, '..'),
      env: {
        SERVIX_SKILLS_DIR: '/nonexistent/servix-skills',
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        LOG_LEVEL: 'warn',
        API_PORT: String(peer2Port),
        DATABASE_URL: peer2DbUrl,
        REDIS_URL: redis2,
        BETTER_AUTH_SECRET: 'peer2-integration-secret-peer2-integration-secret',
        BETTER_AUTH_URL: 'http://localhost:3210',
        WEB_URL: 'http://localhost:3210',
        WEB_PORT: String(peer2Port),
        API_RATE_LIMIT_PER_MIN: '100000',
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    });

    const peer2Base = `http://127.0.0.1:${peer2Port}`;
    const deadline = Date.now() + 30_000;
    let ready = false;
    while (Date.now() < deadline) {
      try {
        if ((await fetch(`${peer2Base}/api/v1/health`)).ok) {
          ready = true;
          break;
        }
      } catch {
        /* booting */
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!ready) throw new Error('Peer2 API failed to boot within 30s');

    const c2 = new DirectClient(peer2Base);
    const si = await c2.req('POST', '/api/auth/sign-in/email', { email, password }, { 'x-forwarded-for': '10.10.20.2' });
    expect(si.status).toBe(200);
    peer2Owner = { client: c2, email, password, orgId: org.id };
  }, 120_000);

  afterAll(async () => {
    if (peer2Proc) {
      peer2Proc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 400));
    }
    if (peer2AdminDbUrl && peer2DbName) {
      const adminClient = new pg.Client({ connectionString: peer2AdminDbUrl });
      await adminClient.connect();
      try {
        await adminClient.query(`DROP DATABASE IF EXISTS ${peer2DbName} WITH (FORCE)`);
      } finally {
        await adminClient.end();
      }
    }
  });

  it('manages persistent identity, step-up rotation/reset, RBAC, and SSRF protections', async () => {
    const anon = new Client();
    expect((await anon.get('/connect/identity')).status).toBe(401);

    const host = await hostCompany('Dev Primary');
    const viewer = await newMember(host.orgId, 'viewer', 'Read Only');

    const idRes = await host.client.get('/connect/identity');
    expect(idRes.status).toBe(200);
    expect(idRes.body.installationId).toBeTruthy();
    expect(idRes.body.fingerprint).toMatch(/^[A-F0-9:]+$/);
    expect(idRes.body.publicKey).toBeTruthy();
    expect(idRes.body.kxPublicKey).toBeTruthy();
    expect(idRes.body.privateKeySealed).toBeUndefined();
    expect(idRes.body.privateKey).toBeUndefined();

    // Viewer does NOT automatically receive connect:read or peer access through their role
    expect((await viewer.client.get('/connect/identity')).status).toBe(403);
    expect((await viewer.client.get('/connect/peers')).body).toEqual([]);
    expect((await viewer.client.patch('/connect/identity', { displayName: 'Hacked' })).status).toBe(403);
    expect((await viewer.client.post('/connect/probe', { address: '192.168.1.50' })).status).toBe(403);
    expect((await viewer.client.post('/connect/pairing-code')).status).toBe(403);

    // Owner updates metadata
    const patchRes = await host.client.patch('/connect/identity', {
      displayName: 'Dev Server 01',
      roleLabel: 'development',
      discoveryEnabled: false,
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.displayName).toBe('Dev Server 01');
    expect(patchRes.body.roleLabel).toBe('development');
    expect(patchRes.body.discoveryEnabled).toBe(false);

    // Discovery disabled returns empty cleanly
    const discDisabled = await host.client.post('/connect/discover');
    expect(discDisabled.status).toBe(200);
    expect(discDisabled.body.enabled).toBe(false);
    expect(discDisabled.body.servers).toEqual([]);

    // Step-up protection on rotate & reset
    expect((await host.client.post('/connect/identity/rotate')).status).toBe(403);
    expect((await host.client.post('/me/step-up', { password: host.password })).status).toBe(200);

    const rotRes = await host.client.post('/connect/identity/rotate');
    expect(rotRes.status).toBe(200);
    expect(rotRes.body.installationId).toBe(idRes.body.installationId);
    expect(rotRes.body.fingerprint).not.toBe(idRes.body.fingerprint);

    const resetRes = await host.client.post('/connect/identity/reset');
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.installationId).not.toBe(idRes.body.installationId);
    expect(resetRes.body.cloneDetected).toBe(false);

    // SSRF protections reject metadata IPs, internal infra ports, and embedded credentials
    expect((await host.client.post('/connect/probe', { address: 'http://169.254.169.254' })).status).toBe(400);
    expect((await host.client.post('/connect/probe', { address: 'http://metadata.google.internal' })).status).toBe(400);
    expect((await host.client.post('/connect/probe', { address: 'http://127.0.0.1:5432' })).status).toBe(400);
    expect((await host.client.post('/connect/probe', { address: 'http://admin:pw@192.168.1.50' })).status).toBe(400);
  }, 90_000);

  it('completes full two-server cryptographic probe, reject, accept, capability proxy, rotation, and revocation', async () => {
    const hostA = await hostCompany('Dev Primary Host');
    await hostA.client.patch('/connect/identity', { displayName: 'Development Server', roleLabel: 'development' });
    await peer2Owner.client.patch('/connect/identity', { displayName: 'Production Server', roleLabel: 'production' });

    const peer2Url = `http://127.0.0.1:${peer2Port}`;
    const idA = (await hostA.client.get('/connect/identity')).body.installationId;

    // 1. Probe verifies cryptographic challenge signature from Peer 2
    const probeRes = await hostA.client.post('/connect/probe', { address: '127.0.0.1', port: peer2Port });
    expect(probeRes.status).toBe(200);
    expect(probeRes.body.identityVerified).toBe(true);
    expect(probeRes.body.peer.compatible).toBe(true);
    expect(probeRes.body.peer.displayName).toBe('Production Server');
    expect(probeRes.body.peer.roleLabel).toBe('production');
    expect(probeRes.body.peer.fingerprint).toMatch(/^[A-F0-9:]+$/);

    const expectedFingerprint = probeRes.body.peer.fingerprint as string;

    // Missing expectedFingerprint is rejected before credentials can be transmitted
    const missingFpRes = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      email: peer2Owner.email,
      password: peer2Owner.password,
      requestedScopes: ['monitoring:read'],
    });
    expect(missingFpRes.status).toBe(400);

    // Fingerprint mismatch rejects safely
    const badFpRes = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      expectedFingerprint: 'AAAA:BBBB:CCCC:DDDD:EEEE:FFFF:0000:1111',
      email: peer2Owner.email,
      password: peer2Owner.password,
      requestedScopes: ['monitoring:read', 'systems:read'],
    });
    expect(badFpRes.status).toBe(409);

    // 2. Pairing code bootstrap -> Rejection & Cancel coordination flows
    const cancelCodeRes = await peer2Owner.client.post('/connect/pairing-code');
    expect(cancelCodeRes.status).toBe(201);
    const reqCancel = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      expectedFingerprint,
      pairingCode: cancelCodeRes.body.code,
      requestedScopes: ['monitoring:read'],
    });
    expect(reqCancel.status).toBe(201);
    const cancelRes = await hostA.client.post(`/connect/requests/${reqCancel.body.id}/cancel`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.status).toBe('cancelled');

    const peer2AfterCancel = await peer2Owner.client.get('/connect/requests');
    const cancelledIncoming = peer2AfterCancel.body.find(
      (r: any) => r.direction === 'incoming' && r.peerInstallationId === idA && r.status === 'cancelled',
    );
    expect(cancelledIncoming).toBeTruthy();
    expect(
      (await peer2Owner.client.post(`/connect/requests/${cancelledIncoming.id}/accept`, { grantedScopes: ['monitoring:read'] })).status,
    ).toBe(409);

    const pairCodeRes = await peer2Owner.client.post('/connect/pairing-code');
    expect(pairCodeRes.status).toBe(201);
    expect(pairCodeRes.body.code).toMatch(/^SVX-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);

    const reqReject = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      expectedFingerprint,
      pairingCode: pairCodeRes.body.code,
      requestedScopes: ['monitoring:read', 'systems:read'],
    });
    expect(reqReject.status).toBe(201);
    expect(reqReject.body.status).toBe('pending_approval');

    // Duplicate outgoing pending request is prevented
    const dupRes = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      expectedFingerprint,
      pairingCode: pairCodeRes.body.code,
      requestedScopes: ['monitoring:read'],
    });
    expect(dupRes.status).toBe(409);

    const peer2Incoming1 = await peer2Owner.client.get('/connect/requests');
    expect(peer2Incoming1.status).toBe(200);
    const incomingReject = peer2Incoming1.body.find(
      (r: any) => r.direction === 'incoming' && r.peerInstallationId === idA && r.status === 'pending_approval',
    );
    expect(incomingReject).toBeTruthy();
    expect(incomingReject.direction).toBe('incoming');
    expect(incomingReject.status).toBe('pending_approval');

    const doReject = await peer2Owner.client.post(`/connect/requests/${incomingReject.id}/reject`);
    expect(doReject.status).toBe(200);
    expect(doReject.body.status).toBe('rejected');

    // Polling from Server A reveals rejection
    const reqsA1 = await hostA.client.get('/connect/requests');
    expect(reqsA1.body.find((r: any) => r.id === reqReject.body.id)?.status).toBe('rejected');

    // Reusing the already-consumed pairing code now fails authentication (401)
    const reuseRes = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      expectedFingerprint,
      pairingCode: pairCodeRes.body.code,
      requestedScopes: ['monitoring:read'],
    });
    expect(reuseRes.status).toBe(401);

    // 3. Better Auth email + password over X25519+AES-256-GCM -> Approval & bidirectional handshake
    const badPwRes = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      expectedFingerprint,
      email: peer2Owner.email,
      password: 'WrongPassword123!',
      requestedScopes: ['monitoring:read', 'systems:read'],
    });
    expect(badPwRes.status).toBe(401);

    const reqAccept = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      expectedFingerprint,
      email: peer2Owner.email,
      password: peer2Owner.password,
      requestedScopes: ['monitoring:read', 'systems:read', 'services:read'],
    });
    expect(reqAccept.status).toBe(201);
    expect(reqAccept.body.status).toBe('pending_approval');

    // Peer 2 receives incoming request with verified admin email and creates a notification
    const peer2Reqs = await peer2Owner.client.get('/connect/requests');
    const incomingAccept = peer2Reqs.body.find(
      (r: any) => r.direction === 'incoming' && r.peerInstallationId === idA && r.status === 'pending_approval',
    );
    expect(incomingAccept).toBeTruthy();
    expect(incomingAccept.adminVerified).toBe(true);
    expect(incomingAccept.verifiedAdminEmail).toBe(peer2Owner.email);

    await settle();
    const notifs2 = await peer2Owner.client.get('/me/notifications');
    expect(notifs2.status).toBe(200);
    expect(
      notifs2.body.items.some(
        (n: any) =>
          n.kind === 'security' &&
          String(n.title).includes('Development Server') &&
          String(n.link).includes('/settings/servix-connect'),
      ),
    ).toBe(true);

    // Accept granting ONLY monitoring:read + systems:read (intentionally omitting services:read)
    const acceptRes = await peer2Owner.client.post(`/connect/requests/${incomingAccept.id}/accept`, {
      grantedScopes: ['monitoring:read', 'systems:read'],
    });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.trustStatus).toBe('trusted');

    // Server A polls /connect/requests -> completes handshake via NAT-safe poll + confirm
    const reqsA2 = await hostA.client.get('/connect/requests');
    expect(reqsA2.body.find((r: any) => r.id === reqAccept.body.id)?.status).toBe('accepted');

    const peersA = await hostA.client.get('/connect/peers');
    expect(peersA.status).toBe(200);
    const peer2OnA = peersA.body.find((p: any) => p.peerInstallationId === probeRes.body.peer.installationId && p.trustStatus === 'trusted');
    expect(peer2OnA).toBeTruthy();
    expect(peer2OnA.sharedSecretSealed).toBeUndefined();
    // Reverse direction is NOT auto-granted without an explicit grant
    expect(peer2OnA.inboundPermissions).toEqual([]);

    const labeledPeer2 = await hostA.client.patch(`/connect/peers/${peer2OnA.id}`, { roleLabel: 'production' });
    expect(labeledPeer2.status).toBe(200);
    expect(labeledPeer2.body.roleLabel).toBe('production');

    const peersB = await peer2Owner.client.get('/connect/peers');
    const peer1OnB = peersB.body.find((p: any) => p.peerInstallationId === idA && p.trustStatus === 'trusted');
    expect(peer1OnB).toBeTruthy();
    expect(peer1OnB.outboundPermissions).toEqual([]);

    // 4. Remote read-only capability proxy respects granted scopes, local RBAC & per-connection user grants
    const remoteSys = await hostA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=systems.overview`);
    expect(remoteSys.status).toBe(200);
    expect(remoteSys.body.health).toBeDefined();

    // Viewer and operator in hostA do NOT automatically have access until explicitly granted per connection
    const viewerA = await newMember(hostA.orgId, 'viewer', 'Monitor Viewer');
    const operatorA = await newMember(hostA.orgId, 'operator', 'Monitor Operator');
    expect((await viewerA.client.get('/connect/peers')).body).toEqual([]);
    expect((await viewerA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=systems.overview`)).status).toBe(403);
    expect((await operatorA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=systems.overview`)).status).toBe(403);

    // Grant viewerA explicit access to peer2OnA; viewerA gets access while operatorA stays blocked
    const grantRes = await hostA.client.patch(`/connect/peers/${peer2OnA.id}`, {
      allowedUserIds: [viewerA.userId],
    });
    expect(grantRes.status).toBe(200);
    expect(grantRes.body.allowedUserIds).toEqual([viewerA.userId]);
    expect((await viewerA.client.get('/connect/peers')).body.map((p: any) => p.id)).toContain(peer2OnA.id);
    expect((await viewerA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=systems.overview`)).status).toBe(200);
    expect((await operatorA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=systems.overview`)).status).toBe(403);

    // Removing the per-connection user grant immediately revokes viewerA access
    await hostA.client.patch(`/connect/peers/${peer2OnA.id}`, { allowedUserIds: [] });
    expect((await viewerA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=systems.overview`)).status).toBe(403);

    // Scope NOT granted on Peer 2 ('services:read') is rejected by Peer 2
    const deniedScope = await hostA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=server.services.overview`);
    expect(deniedScope.status).toBe(403);

    // 5. Credential rotation preserves working remote capabilities
    expect((await hostA.client.post(`/connect/peers/${peer2OnA.id}/rotate-credentials`)).status).toBe(403);
    expect((await hostA.client.post('/me/step-up', { password: hostA.password })).status).toBe(200);
    const rotPeer = await hostA.client.post(`/connect/peers/${peer2OnA.id}/rotate-credentials`);
    expect(rotPeer.status).toBe(200);

    const postRotateRemote = await hostA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=systems.services`);
    expect(postRotateRemote.status).toBe(200);
    expect(Array.isArray(postRotateRemote.body)).toBe(true);

    // 6. Replay protection rejects duplicate challenge/handshake/peer-request timestamps or nonces
    const directPeerRes = await fetch(`${peer2Url}/api/v1/connect/peer/capability`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-servix-peer': idA,
        'x-servix-timestamp': '2020-01-01T00:00:00.000Z',
        'x-servix-nonce': 'stale-nonce-123456',
        'x-servix-hmac': 'invalid-hmac-value',
      },
      body: JSON.stringify({ sealed: 'v1.invalid.invalid.invalid' }),
    });
    expect(directPeerRes.status).toBe(401);

    // Explicit inbound grant works; reconnecting after revocation must NOT retain prior inboundPermissions
    const inboundGrant = await hostA.client.patch(`/connect/peers/${peer2OnA.id}`, {
      inboundPermissions: ['monitoring:read'],
    });
    expect(inboundGrant.status).toBe(200);
    expect(inboundGrant.body.inboundPermissions).toEqual(['monitoring:read']);

    // 7. Immediate local revocation erases secrets and stops all future remote calls fail-closed
    const revokeRes = await hostA.client.post(`/connect/peers/${peer2OnA.id}/revoke`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.trustStatus).toBe('revoked');

    const [revokedRow] = await sql(
      `SELECT "peerSecretSealed", "previousSecretSealed", "pendingSecretSealed" FROM connect_peer WHERE id = $1`,
      [peer2OnA.id],
    );
    expect(revokedRow.peerSecretSealed).toBeNull();
    expect(revokedRow.previousSecretSealed).toBeNull();
    expect(revokedRow.pendingSecretSealed).toBeNull();

    const postRevokeRemote = await hostA.client.get(`/connect/peers/${peer2OnA.id}/remote?capability=systems.overview`);
    expect(postRevokeRemote.status).toBe(403);

    // Reconnecting the previously revoked peer resets prior inboundPermissions back to []
    const reconnectCode = await peer2Owner.client.post('/connect/pairing-code');
    const reqReconnect = await hostA.client.post('/connect/requests', {
      address: peer2Url,
      expectedFingerprint,
      pairingCode: reconnectCode.body.code,
      requestedScopes: ['monitoring:read'],
    });
    expect(reqReconnect.status).toBe(201);
    const peer2ReqsRecon = await peer2Owner.client.get('/connect/requests');
    const incRecon = peer2ReqsRecon.body.find(
      (r: any) => r.direction === 'incoming' && r.peerInstallationId === idA && r.status === 'pending_approval',
    );
    expect(incRecon).toBeTruthy();
    await peer2Owner.client.post(`/connect/requests/${incRecon.id}/accept`, { grantedScopes: ['monitoring:read'] });
    await hostA.client.get('/connect/requests');
    const peersAfterRecon = await hostA.client.get('/connect/peers');
    const reconnectedPeer2 = peersAfterRecon.body.find((p: any) => p.id === peer2OnA.id);
    expect(reconnectedPeer2.trustStatus).toBe('trusted');
    expect(reconnectedPeer2.inboundPermissions).toEqual([]);

    // Audit events captured lifecycle without leaking passwords or secrets
    const eventsA = await hostA.client.get('/connect/events?limit=50');
    expect(eventsA.status).toBe(200);
    const kinds = eventsA.body.map((e: any) => e.kind);
    expect(kinds).toContain('request_sent');
    expect(kinds).toContain('peer_connected');
    expect(kinds).toContain('credentials_rotated');
    expect(kinds).toContain('peer_revoked');
    const serializedEvents = JSON.stringify(eventsA.body);
    expect(serializedEvents).not.toContain(peer2Owner.password);

    // Clone detection column persists cleanly alongside identity state
    await sql(
      `UPDATE connect_identity SET "hostBindingHash" = 'mismatched-clone-hash', "cloneDetected" = true WHERE "organizationId" = $1`,
      [hostA.orgId],
    );
    const clonedId = await hostA.client.get('/connect/identity');
    expect(clonedId.status).toBe(200);
    expect(clonedId.body.cloneDetected).toBe(true);

    // 8. Phase 2 Permission Upgrade Workflow & Immediate Downgrade Synchronization
    // Phase 1 reconnect above leaves peer2OnA on read-only ['monitoring:read']. Request Docker & Services upgrades:
    const upgradeReq = await hostA.client.post(`/connect/peers/${peer2OnA.id}/permission-requests`, {
      accessLevel: 'custom',
      requestedScopes: ['docker:read', 'docker:manage', 'services:read', 'services:manage'],
      reason: 'Need Docker and service restart access for staging validation',
    });
    expect(upgradeReq.status).toBe(201);
    expect(upgradeReq.body.status).toBe('pending_approval');

    // Duplicate concurrent permission request while pending is rejected
    const dupUpgrade = await hostA.client.post(`/connect/peers/${peer2OnA.id}/permission-requests`, {
      accessLevel: 'full_admin',
      requestedScopes: ['monitoring:read', 'docker:manage'],
    });
    expect(dupUpgrade.status).toBe(409);

    // Destination (Peer 2) sees incoming permission request and cannot decide without step-up authentication
    const peer2PermList = await peer2Owner.client.get('/connect/permission-requests');
    expect(peer2PermList.status).toBe(200);
    const incPermReq = peer2PermList.body.find(
      (r: any) => r.direction === 'incoming' && r.status === 'pending_approval',
    );
    expect(incPermReq).toBeTruthy();

    const noStepUpDecide = await peer2Owner.client.post(`/connect/permission-requests/${incPermReq.id}/decide`, {
      decision: 'approve',
    });
    expect(noStepUpDecide.status).toBe(403);
    expect(noStepUpDecide.body.code).toBe('STEP_UP_REQUIRED');

    // Unlock step-up on Peer 2 and partially approve a subset (excluding services:manage), binding delegated owner user
    expect((await peer2Owner.client.post('/me/step-up', { password: peer2Owner.password })).status).toBe(200);
    const partialRes = await peer2Owner.client.post(`/connect/permission-requests/${incPermReq.id}/decide`, {
      decision: 'partial',
      grantedScopes: ['docker:read', 'docker:manage', 'services:read'],
      note: 'Docker management approved; service restarts kept read-only',
    });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.status).toBe('partially_approved');
    expect(partialRes.body.delegatedUserId).toBeTruthy();

    // Reject injecting an unrequested scope during partial approval
    const reqForInjectTest = await hostA.client.post(`/connect/peers/${peer2OnA.id}/permission-requests`, {
      accessLevel: 'custom',
      requestedScopes: ['files:read'],
    });
    expect(reqForInjectTest.status).toBe(201);
    const peer2PermList2 = await peer2Owner.client.get('/connect/permission-requests');
    const incPermReq2 = peer2PermList2.body.find(
      (r: any) => r.direction === 'incoming' && r.status === 'pending_approval',
    );
    expect(incPermReq2).toBeTruthy();
    const badSubset = await peer2Owner.client.post(`/connect/permission-requests/${incPermReq2.id}/decide`, {
      decision: 'partial',
      grantedScopes: ['files:read', 'system:power'],
    });
    expect(badSubset.status).toBe(400);

    // Reject second request cleanly
    const rejectedPerm = await peer2Owner.client.post(`/connect/permission-requests/${incPermReq2.id}/decide`, {
      decision: 'reject',
    });
    expect(rejectedPerm.status).toBe(200);
    expect(rejectedPerm.body.status).toBe('rejected');

    // Sync Server A (origin) so outgoing request reflects rejection + Peer 2 grantedScopes
    const syncedReqsA = await hostA.client.get('/connect/permission-requests');
    expect(syncedReqsA.status).toBe(200);
    const peer2UpdatedOnA = (await hostA.client.get(`/connect/peers/${peer2OnA.id}`)).body;
    expect(peer2UpdatedOnA.outboundPermissions).toEqual(['docker:read', 'docker:manage', 'services:read']);

    // Immediate reduction on Peer 2 takes effect immediately on Peer 2 and syncs to Server A on check/heartbeat
    const peer1OnBReconn = (await peer2Owner.client.get('/connect/peers')).body.find(
      (p: any) => p.peerInstallationId === idA && p.trustStatus === 'trusted',
    );
    expect(peer1OnBReconn).toBeTruthy();
    const downgradeRes = await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: ['docker:read'],
    });
    expect(downgradeRes.status).toBe(200);
    expect(downgradeRes.body.inboundPermissions).toEqual(['docker:read']);

    const peer2AfterDowngradeOnA = (await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`)).body;
    expect(peer2AfterDowngradeOnA.outboundPermissions).toEqual(['docker:read']);

    // Clearing delegatedUserId while holding administrative/streaming scopes is rejected
    const clearDelegateErr = await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: ['docker:manage'],
      delegatedUserId: null,
    });
    expect(clearDelegateErr.status).toBe(400);
    expect(clearDelegateErr.body.code).toBe('DELEGATED_USER_REQUIRED');

    // 9. Phase 2 Remote Operation Dispatch, Security, Step-Up, Confirmation, Idempotency & Cross-Server Isolation
    // Reject unknown operation identifiers (no arbitrary forwarding)
    const unknownOp = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/arbitrary.exec.cmd`, {});
    expect(unknownOp.status).toBe(400);
    expect(unknownOp.body.code).toBe('OPERATION_NOT_SUPPORTED');

    // Reject streaming-only operations via JSON operation dispatcher
    const streamOpOnJson = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/get.server.files.download`,
      { query: { path: '/etc/hosts' } },
    );
    expect(streamOpOnJson.status).toBe(400);
    expect(streamOpOnJson.body.code).toBe('STREAMING_REQUIRED');

    // Reject operation whose required scope was not granted (peer2OnA currently only has docker:read)
    const deniedScopeOp = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/post.chats`, {});
    expect(deniedScopeOp.status).toBe(403);
    expect(deniedScopeOp.body.code).toBe('PEER_SCOPE_DENIED');

    // Upgrade Peer 2 grant for Peer 1 to include ai:chat + packages:manage + system:power (for step-up/destructive checks) and sync A
    const grantChatOnB = await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: ['docker:read', 'ai:chat', 'packages:manage', 'system:power'],
    });
    expect(grantChatOnB.status).toBe(200);
    await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`);

    // Operation requiring step-up & destructive confirmation fails safely until both are satisfied
    const rebootNoConfirm = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.boot.reboot`,
      {},
    );
    expect(rebootNoConfirm.status).toBe(400);
    expect(rebootNoConfirm.body.code).toBe('CONFIRMATION_REQUIRED');

    const rebootWrongTarget = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.boot.reboot`,
      { confirmation: { installationId: idA, displayName: 'Development Server', targetResource: '/server/boot/reboot' } },
    );
    expect(rebootWrongTarget.status).toBe(400);
    expect(rebootWrongTarget.body.code).toBe('CONFIRMATION_REQUIRED');

    const freshOperator = await newMember(hostA.orgId, 'operator', 'Operator Without Peer Grant');
    const opDeniedPeer = await freshOperator.client.post(
      `/connect/peers/${peer2OnA.id}/operations/get.systems.services`,
      {},
    );
    expect(opDeniedPeer.status).toBe(403);

    const freshAdmin = await newMember(hostA.orgId, 'admin', 'Fresh Admin Without StepUp');
    const peer2IdentityOnB = (await peer2Owner.client.get('/connect/identity')).body;
    expect(peer2IdentityOnB.installationId).toBe(peer2OnA.peerInstallationId);
    const rebootNoStepUp = await freshAdmin.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.boot.reboot`,
      {
        body: { mode: 'normal' },
        confirmation: {
          installationId: peer2IdentityOnB.installationId,
          displayName: peer2IdentityOnB.displayName,
          targetResource: '/server/boot/reboot',
        },
      },
    );
    expect(rebootNoStepUp.status, JSON.stringify(rebootNoStepUp.body)).toBe(403);
    expect(rebootNoStepUp.body.code).toBe('STEP_UP_REQUIRED');

    // Non-idempotent remote write (post.chats) executes on Peer 2 ONLY with explicit operationUuid
    const opUuid = randomUUID();
    const createRemoteChat = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/post.chats`, {
      operationUuid: opUuid,
      targetResource: '/chats',
    });
    expect(createRemoteChat.status, JSON.stringify(createRemoteChat.body)).toBe(200);
    expect(createRemoteChat.body.replayed).toBe(false);
    expect(createRemoteChat.body.operationUuid).toBe(opUuid);
    const createdChatId = createRemoteChat.body.data?.id as string;
    expect(createdChatId).toBeTruthy();

    // Verify isolation: chat exists on Peer 2 and does NOT exist on Host A
    const peer2ChatsAfter = await peer2Owner.client.get('/chats');
    expect(peer2ChatsAfter.status).toBe(200);
    expect(peer2ChatsAfter.body.some((c: any) => c.id === createdChatId)).toBe(true);
    const hostAChatsAfter = await hostA.client.get('/chats');
    expect(hostAChatsAfter.status).toBe(200);
    expect(hostAChatsAfter.body.some((c: any) => c.id === createdChatId)).toBe(false);

    // Replaying exact same operationUuid does not re-execute (idempotency & retry safety)
    const replayRemoteChat = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/post.chats`, {
      operationUuid: opUuid,
      targetResource: '/chats',
    });
    expect(replayRemoteChat.status, JSON.stringify(replayRemoteChat.body)).toBe(200);
    expect(replayRemoteChat.body.replayed).toBe(true);
    expect(replayRemoteChat.body.data?.id).toBe(createdChatId);
    const mismatched = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/post.chats`, {
      operationUuid: opUuid, targetResource: '/different',
    });
    expect(mismatched.status).toBe(409);
    expect(mismatched.body.code).toBe('OPERATION_IDENTITY_MISMATCH');

    const concurrentUuid = randomUUID();
    const concurrent = await Promise.all(Array.from({ length: 4 }, () =>
      hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/post.chats`, {
        operationUuid: concurrentUuid, targetResource: '/chats',
      }),
    ));
    expect(concurrent.filter((r) => r.status === 200 && !r.body.replayed)).toHaveLength(1);
    expect(concurrent.every((r) => r.status === 200 || r.body.code === 'OPERATION_IN_PROGRESS')).toBe(true);


    // Operation status query & ledger reflect completion on origin and audit on both servers
    const statusRes = await hostA.client.get(`/connect/peers/${peer2OnA.id}/operations/${opUuid}/status`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.status).toBe('completed');
    const opsListA = await hostA.client.get('/connect/operations?limit=20');
    expect(opsListA.status).toBe(200);
    expect(opsListA.body.some((o: any) => o.operationUuid === opUuid && o.status === 'completed')).toBe(true);
    const eventsB = await peer2Owner.client.get('/connect/events?limit=25');
    expect(eventsB.body.some((e: any) => e.kind === 'operation_executed' && e.correlationId === opUuid)).toBe(true);

    // Destructive delete requires exact target installation confirmation and removes ONLY on Peer 2
    const delMissingConfirm = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/delete.chats.by_id`, {
      params: { id: createdChatId },
    });
    expect(delMissingConfirm.status).toBe(400);
    expect(delMissingConfirm.body.code).toBe('CONFIRMATION_REQUIRED');

    const delOk = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/delete.chats.by_id`, {
      params: { id: createdChatId },
      targetResource: `/chats/${createdChatId}`,
      confirmation: {
        installationId: peer2IdentityOnB.installationId,
        displayName: peer2IdentityOnB.displayName,
        targetResource: `/chats/${createdChatId}`,
      },
    });
    expect(delOk.status, JSON.stringify(delOk.body)).toBe(200);
    const peer2ChatsFinal = await peer2Owner.client.get('/chats');
    expect(peer2ChatsFinal.body.some((c: any) => c.id === createdChatId)).toBe(false);

    // 10. Phase 2 Milestone 4: Docker & System Services remote permission isolation
    // peer2OnA currently lacks 'docker:manage' & 'services:manage', so both fail closed (403 PEER_SCOPE_DENIED)
    const deniedDockerAction = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.docker.containers.action`,
      {
        body: { id: 'nginx', action: 'restart' },
        confirmation: {
          installationId: peer2IdentityOnB.installationId,
          displayName: peer2IdentityOnB.displayName,
          targetResource: 'nginx',
        },
      },
    );
    expect(deniedDockerAction.status).toBe(403);
    expect(deniedDockerAction.body.code).toBe('PEER_SCOPE_DENIED');

    const deniedServiceAction = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.services.action`,
      {
        body: { name: 'nginx', action: 'restart' },
        confirmation: {
          installationId: peer2IdentityOnB.installationId,
          displayName: peer2IdentityOnB.displayName,
          targetResource: 'nginx',
        },
      },
    );
    expect(deniedServiceAction.status).toBe(403);
    expect(deniedServiceAction.body.code).toBe('PEER_SCOPE_DENIED');

    // Grant docker:manage + services:read + services:manage on Peer 2 and sync on Host A
    await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: ['docker:read', 'docker:manage', 'services:read', 'services:manage'],
    });
    await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`);

    // Now operations pass Origin RBAC/scope/confirmation AND Destination delegation/RBAC (failing only on test host-agent socket)
    const dockerReachDest = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.docker.containers.action`,
      {
        body: { id: 'nginx', action: 'restart' },
        targetResource: 'nginx',
        confirmation: {
          installationId: peer2IdentityOnB.installationId,
          displayName: peer2IdentityOnB.displayName,
          targetResource: 'nginx',
        },
      },
    );
    expect([502, 503]).toContain(dockerReachDest.status);
    expect(dockerReachDest.body.code).not.toBe('PEER_SCOPE_DENIED');
    expect(dockerReachDest.body.code).not.toBe('FORBIDDEN');

    const serviceReachDest = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.services.action`,
      {
        body: { name: 'nginx', action: 'restart' },
        targetResource: 'nginx',
        confirmation: {
          installationId: peer2IdentityOnB.installationId,
          displayName: peer2IdentityOnB.displayName,
          targetResource: 'nginx',
        },
      },
    );
    expect([502, 503]).toContain(serviceReachDest.status);
    expect(serviceReachDest.body.code).not.toBe('PEER_SCOPE_DENIED');
    expect(serviceReachDest.body.code).not.toBe('FORBIDDEN');

    // 11. Phase 2 Milestone 5: Encrypted Peer Streaming, Stream Tickets, Step-Up & WS Security
    // Stream ticket without terminal:access is rejected
    const noTermTicket = await hostA.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'terminal',
      params: { mode: 'shell' },
    });
    expect(noTermTicket.status).toBe(403);
    expect(noTermTicket.body.code).toBe('PEER_SCOPE_DENIED');

    // Grant terminal:access + docker:console on Peer 2 and sync on Host A
    await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: ['docker:read', 'docker:manage', 'docker:console', 'terminal:access'],
    });
    await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`);

    // Invalid tmux session name is rejected at parameter boundary
    const badTmuxTicket = await hostA.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'terminal',
      params: { mode: 'tmux', session: '../bad/name' },
    });
    expect(badTmuxTicket.status).toBe(400);

    // container_shell requires step-up proof (freshAdmin lacks step-up)
    const shellNoStepUp = await freshAdmin.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'container_shell',
      params: { id: 'nginx-app' },
    });
    expect(shellNoStepUp.status).toBe(403);
    expect(shellNoStepUp.body.code).toBe('STEP_UP_REQUIRED');

    // Authorized administrator obtains a single-use encrypted stream ticket from Peer 2
    const termTicket = await hostA.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'terminal',
      params: { mode: 'shell' },
    });
    expect(termTicket.status, JSON.stringify(termTicket.body)).toBe(200);
    expect(termTicket.body.ticket).toBeTruthy();
    expect(termTicket.body.sessionId).toBeTruthy();
    expect(termTicket.body.streamType).toBe('terminal');

    // Unauthenticated WebSocket upgrade against destination peer stream endpoint fails closed
    const unauthWsStatus = await new Promise<number>((resolveStatus, rejectStatus) => {
      const req = http.request(
        {
          host: '127.0.0.1',
          port: peer2Port,
          path: `/api/v1/connect/peer/stream/ws?sessionId=${encodeURIComponent(termTicket.body.sessionId)}`,
          headers: {
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': Buffer.from(randomUUID().slice(0, 16)).toString('base64'),
          },
        },
        (res) => {
          res.resume();
          resolveStatus(res.statusCode ?? 0);
        },
      );
      req.on('upgrade', (_res, sock) => {
        sock.destroy();
        resolveStatus(101);
      });
      req.on('error', rejectStatus);
      req.end();
    });
    expect(unauthWsStatus).toBe(403);

    // Unauthenticated origin WebSocket upgrade without cookie/ticket fails closed
    const apiUrl = new URL(inject('api'));
    const unauthOriginWs = await new Promise<number>((resolveStatus, rejectStatus) => {
      const req = http.request(
        {
          host: apiUrl.hostname,
          port: Number(apiUrl.port),
          path: `/api/v1/connect/peers/${peer2OnA.id}/ws?streamTicket=${encodeURIComponent(termTicket.body.ticket)}`,
          headers: {
            Origin: 'http://localhost:3210',
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': Buffer.from(randomUUID().slice(0, 16)).toString('base64'),
          },
        },
        (res) => {
          res.resume();
          resolveStatus(res.statusCode ?? 0);
        },
      );
      req.on('upgrade', (_res, sock) => {
        sock.destroy();
        resolveStatus(101);
      });
      req.on('error', rejectStatus);
      req.end();
    });
    expect([401, 403]).toContain(unauthOriginWs);

    // 12. Phase 2 Milestone 6: Remote VMs, VM Consoles, Encrypted File Transfers & Sensitive File Protection
    // VM console ticket and VM screen require vms:console
    const noVmConsoleTicket = await hostA.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'vm_console',
      params: { name: 'ubuntu-24' },
    });
    expect(noVmConsoleTicket.status).toBe(403);
    expect(noVmConsoleTicket.body.code).toBe('PEER_SCOPE_DENIED');

    const noVmScreen = await hostA.client.get(`/connect/peers/${peer2OnA.id}/vms/ubuntu-24/screen`);
    expect(noVmScreen.status).toBe(403);
    expect(noVmScreen.body.code).toBe('PEER_SCOPE_DENIED');

    // File download & upload require files:download / files:upload
    const noFileDl = await hostA.client.get(
      `/connect/peers/${peer2OnA.id}/files/download?path=${encodeURIComponent('/srv/app/config.yml')}`,
    );
    expect(noFileDl.status).toBe(403);
    expect(noFileDl.body.code).toBe('PEER_SCOPE_DENIED');

    const noFileUp = await hostA.client.req(
      'PUT',
      `/api/v1/connect/peers/${peer2OnA.id}/files/upload?dir=${encodeURIComponent('/srv/app')}&name=note.txt`,
      { raw: true },
      { 'content-type': 'application/octet-stream' },
    );
    expect(noFileUp.status).toBe(403);
    expect(noFileUp.body.code).toBe('PEER_SCOPE_DENIED');

    // Grant VM & File scopes on Peer 2 and sync Host A
    await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: [
        'docker:read',
        'docker:manage',
        'docker:console',
        'terminal:access',
        'vms:summary',
        'vms:read',
        'vms:manage',
        'vms:console',
        'files:read',
        'files:download',
        'files:upload',
        'files:write',
        'files:delete',
      ],
    });
    await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`);

    // Sensitive file download requires step-up proof (freshAdmin has not confirmed password)
    const sensitiveNoStepUp = await freshAdmin.client.get(
      `/connect/peers/${peer2OnA.id}/files/download?path=${encodeURIComponent('/srv/app/.env')}`,
    );
    expect(sensitiveNoStepUp.status).toBe(403);
    expect(sensitiveNoStepUp.body.code).toBe('STEP_UP_REQUIRED');

    // Invalid VM console name fails parameter validation
    const badVmTicket = await hostA.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'vm_console',
      params: { name: '../bad/vm' },
    });
    expect(badVmTicket.status).toBe(400);

    // Authorized administrator obtains single-use encrypted VM console stream ticket
    const vmTicket = await hostA.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'vm_console',
      params: { name: 'ubuntu-24' },
    });
    expect(vmTicket.status, JSON.stringify(vmTicket.body)).toBe(200);
    expect(vmTicket.body.ticket).toBeTruthy();
    expect(vmTicket.body.streamType).toBe('vm_console');

    // File write step-up requirement & destructive delete confirmation enforcement on dispatch
    const writeNoStepUp = await freshAdmin.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.files.write`,
      { body: { path: '/srv/app/note.txt', content: 'hi' }, operationUuid: randomUUID() },
    );
    expect(writeNoStepUp.status).toBe(403);
    expect(writeNoStepUp.body.code).toBe('STEP_UP_REQUIRED');

    const vmDeleteNoConfirm = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.vms.delete`,
      { body: { name: 'ubuntu-24', removeStorage: false }, operationUuid: randomUUID() },
    );
    expect(vmDeleteNoConfirm.status).toBe(400);
    expect(vmDeleteNoConfirm.body.code).toBe('CONFIRMATION_REQUIRED');

    // Streaming file download / upload & VM screen authenticate + authorize delegation end-to-end on Peer 2
    // (No host-agent socket is attached in API e2e, so reaching [502, 503] confirms full peer auth + delegation)
    const fileDlReach = await hostA.client.get(
      `/connect/peers/${peer2OnA.id}/files/download?path=${encodeURIComponent('/srv/app/readme.txt')}`,
    );
    expect([502, 503]).toContain(fileDlReach.status);
    expect(fileDlReach.body.code).not.toBe('PEER_SCOPE_DENIED');

    const vmScreenReach = await hostA.client.get(`/connect/peers/${peer2OnA.id}/vms/ubuntu-24/screen`);
    expect([502, 503]).toContain(vmScreenReach.status);
    expect(vmScreenReach.body.code).not.toBe('PEER_SCOPE_DENIED');

    // Unauthenticated direct peer file/VM stream calls fail closed
    const directPeerDl = await fetch(`http://127.0.0.1:${peer2Port}/api/v1/connect/peer/files/download`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sealed: 'unauthenticated-test-frame' }),
    });
    expect([401, 403]).toContain(directPeerDl.status);

    const directPeerUp = await fetch(`http://127.0.0.1:${peer2Port}/api/v1/connect/peer/files/upload`, {
      method: 'PUT',
      body: 'unauthorized',
    });
    expect([401, 403]).toContain(directPeerUp.status);

    // 13. Phase 2 Milestone 7: Remote Advanced Administration & Power Scope Enforcement
    // Grant packages:manage WITHOUT system:power first — reboot must STILL be denied
    await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: ['docker:read', 'packages:manage'],
    });
    await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`);

    const rebootDeniedWithPackages = await hostA.client.post(
      `/connect/peers/${peer2OnA.id}/operations/post.server.boot.reboot`,
      {
        body: { mode: 'normal' },
        confirmation: {
          installationId: peer2OnA.peerInstallationId,
          displayName: peer2OnA.displayName,
          targetResource: 'server',
        },
        operationUuid: randomUUID(),
      },
    );
    expect(rebootDeniedWithPackages.status).toBe(403);
    expect(rebootDeniedWithPackages.body.code).toBe('PEER_SCOPE_DENIED');

    for (const op of [
      'post.server.storage.format',
      'post.server.smb.shares',
      'post.server.network.config',
      'post.server.security.firewall.enabled',
      'post.server.system.shutdown',
    ]) {
      const res = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/${op}`, {
        body: {},
        operationUuid: randomUUID(),
      });
      expect(res.status, op).toBe(403);
      expect(res.body.code, op).toBe('PEER_SCOPE_DENIED');
    }

    // Grant full Milestone 7 scopes and verify step-up + destructive confirmation + delegation
    await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: [
        'docker:read',
        'storage:read',
        'storage:manage',
        'smb:read',
        'smb:manage',
        'network:read',
        'network:manage',
        'security:manage',
        'packages:manage',
        'accounts:manage',
        'system:config',
        'system:power',
      ],
    });
    await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`);

    // Fresh admin without step-up gets STEP_UP_REQUIRED on storage format, reboot, and shutdown
    for (const [op, body, targetResource] of [
      ['post.server.storage.format', { device: '/dev/sdb1', fsType: 'ext4' }, '/dev/sdb1'],
      ['post.server.boot.reboot', { mode: 'normal' }, 'server'],
      ['post.server.system.shutdown', {}, 'server'],
    ] as const) {
      const noStepUp = await freshAdmin.client.post(`/connect/peers/${peer2OnA.id}/operations/${op}`, {
        body,
        confirmation: {
          installationId: peer2OnA.peerInstallationId,
          displayName: peer2OnA.displayName,
          targetResource,
        },
        operationUuid: randomUUID(),
      });
      expect(noStepUp.status, op).toBe(403);
      expect(noStepUp.body.code, op).toBe('STEP_UP_REQUIRED');
    }

    // Missing destructive confirmation fails closed with CONFIRMATION_REQUIRED
    for (const [op, body] of [
      ['post.server.storage.format', { device: '/dev/sdb1', fsType: 'ext4' }],
      ['post.server.boot.reboot', { mode: 'normal' }],
      ['post.server.system.shutdown', {}],
      ['post.server.network.config', { name: 'eth0', ipv4: { method: 'dhcp' }, ipv6: { method: 'ignore' } }],
      ['post.server.security.firewall.enabled', { enabled: true }],
    ] as const) {
      const noConfirm = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/${op}`, {
        body,
        operationUuid: randomUUID(),
      });
      expect(noConfirm.status, op).toBe(400);
      expect(noConfirm.body.code, op).toBe('CONFIRMATION_REQUIRED');
    }

    // Valid target confirmation + step-up passes peer authorization & reaches destination dispatcher
    for (const [op, body, targetResource] of [
      ['post.server.storage.format', { device: '/dev/sdb1', fsType: 'ext4' }, '/dev/sdb1'],
      ['post.server.boot.reboot', { mode: 'normal' }, 'server'],
      ['post.server.system.shutdown', {}, 'server'],
      ['post.server.network.config', { name: 'eth0', ipv4: { method: 'dhcp', addresses: [], gateway: null }, ipv6: { method: 'auto', addresses: [] }, dns: [], mtu: null, routes: [] }, 'eth0'],
    ] as const) {
      const reach = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/${op}`, {
        body,
        confirmation: {
          installationId: peer2OnA.peerInstallationId,
          displayName: peer2OnA.displayName,
          targetResource,
        },
        operationUuid: randomUUID(),
      });
      expect([502, 503], op).toContain(reach.status);
      expect(reach.body.code, op).not.toBe('PEER_SCOPE_DENIED');
      expect(reach.body.code, op).not.toBe('STEP_UP_REQUIRED');
      expect(reach.body.code, op).not.toBe('CONFIRMATION_REQUIRED');
    }

    // 14. Phase 2 Milestone 8: Automations, Scheduled Jobs, Isolated AI Chat, AI Agents & Skills
    // Without automation/ai scopes, read & write operations are denied
    for (const op of ['get.server.automations', 'get.server.jobs', 'get.chats', 'get.ai_agents', 'get.skills']) {
      const denied = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/${op}`, {
        operationUuid: randomUUID(),
      });
      expect(denied.status, op).toBe(403);
      expect(denied.body.code, op).toBe('PEER_SCOPE_DENIED');
    }

    // Grant automation:read ONLY -> automation read operations pass peer auth, but secrets & mutations are blocked
    await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: ['automation:read'],
    });
    await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`);

    const autoCapOk = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.server.automations.capabilities`, {
      operationUuid: randomUUID(),
    });
    expect([200, 502, 503]).toContain(autoCapOk.status);
    expect(autoCapOk.body.code).not.toBe('PEER_SCOPE_DENIED');
    const autoTemplatesOk = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.server.automations.templates`, {
      operationUuid: randomUUID(),
    });
    expect(autoTemplatesOk.status).toBe(200);
    const autoListReach = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.server.automations`, {
      operationUuid: randomUUID(),
    });
    expect([200, 502, 503]).toContain(autoListReach.status);
    expect(autoListReach.body.code).not.toBe('PEER_SCOPE_DENIED');
    const autoRunsReach = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.server.automations.runs`, {
      operationUuid: randomUUID(),
    });
    expect([200, 502, 503]).toContain(autoRunsReach.status);
    expect(autoRunsReach.body.code).not.toBe('PEER_SCOPE_DENIED');

    const secretsDenied = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.server.automations.secrets`, {
      operationUuid: randomUUID(),
    });
    expect(secretsDenied.status).toBe(403);
    expect(secretsDenied.body.code).toBe('PEER_SCOPE_DENIED');

    const autoRunDenied = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/post.server.automations.by_id.run`, {
      params: { id: 'auto_1' },
      operationUuid: randomUUID(),
    });
    expect(autoRunDenied.status).toBe(403);
    expect(autoRunDenied.body.code).toBe('PEER_SCOPE_DENIED');

    // Grant full Milestone 8 scopes (automation + AI Chat + AI Agents)
    await peer2Owner.client.patch(`/connect/peers/${peer1OnBReconn.id}`, {
      inboundPermissions: [
        'automation:read',
        'automation:manage',
        'automation:run',
        'ai:chat',
        'ai:agents',
      ],
    });
    await hostA.client.post(`/connect/peers/${peer2OnA.id}/reconnect`);

    // DB-backed secrets metadata & step-up / confirmation enforcement
    const secretsOk = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.server.automations.secrets`, {
      operationUuid: randomUUID(),
    });
    expect(secretsOk.status).toBe(200);
    expect(Array.isArray(secretsOk.body.data)).toBe(true);

    const jobSaveNoStepUp = await freshAdmin.client.post(`/connect/peers/${peer2OnA.id}/operations/post.server.jobs`, {
      body: { name: 'nightly', description: '', command: 'echo ok', schedule: '0 3 * * *', category: 'maintenance', enabled: false },
      targetResource: 'nightly',
      operationUuid: randomUUID(),
    });
    expect(jobSaveNoStepUp.status).toBe(403);
    expect(jobSaveNoStepUp.body.code).toBe('STEP_UP_REQUIRED');

    const autoCreateReach = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/post.server.automations`, {
      body: {
        name: 'Phase 2 Remote Health Check',
        source: '#!/usr/bin/env bash\necho ok\n',
      },
      targetResource: 'Phase 2 Remote Health Check',
      operationUuid: randomUUID(),
    });
    expect([200, 201, 502, 503]).toContain(autoCreateReach.status);
    expect(autoCreateReach.body.code).not.toBe('PEER_SCOPE_DENIED');

    // Deleting automation requires target confirmation; confirmed delete reaches destination handler ONLY
    const autoDeleteNoConfirm = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/delete.server.automations.by_id`, {
      params: { id: 'auto_missing_1' },
      operationUuid: randomUUID(),
    });
    expect(autoDeleteNoConfirm.status).toBe(400);
    expect(autoDeleteNoConfirm.body.code).toBe('CONFIRMATION_REQUIRED');

    const autoDeleteReach = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/delete.server.automations.by_id`, {
      params: { id: 'auto_missing_1' },
      targetResource: 'auto_missing_1',
      confirmation: {
        installationId: peer2OnA.peerInstallationId,
        displayName: peer2OnA.displayName,
        targetResource: 'auto_missing_1',
      },
      operationUuid: randomUUID(),
    });
    expect([200, 404, 502, 503]).toContain(autoDeleteReach.status);
    expect(autoDeleteReach.body.code).not.toBe('PEER_SCOPE_DENIED');
    expect(autoDeleteReach.body.code).not.toBe('CONFIRMATION_REQUIRED');

    // Isolated AI Chat conversations on Peer 2 (never appear in Host A's local chats)
    const remoteChatCreate = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/post.chats`, {
      operationUuid: randomUUID(),
    });
    expect([200, 201]).toContain(remoteChatCreate.status);
    const remoteChatId = remoteChatCreate.body.data.id as string;
    expect(remoteChatId).toBeTruthy();

    const hostALocalChats = await hostA.client.get('/chats');
    expect(hostALocalChats.status).toBe(200);
    expect(hostALocalChats.body.some((c: { id: string }) => c.id === remoteChatId)).toBe(false);

    const peerBRemoteChats = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.chats`, {
      operationUuid: randomUUID(),
    });
    expect(peerBRemoteChats.status).toBe(200);
    expect(peerBRemoteChats.body.data.some((c: { id: string }) => c.id === remoteChatId)).toBe(true);

    const remoteChatRename = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/patch.chats.by_id`, {
      params: { id: remoteChatId },
      body: { title: 'Peer 2 Remote Ops' },
      targetResource: remoteChatId,
      operationUuid: randomUUID(),
    });
    expect(remoteChatRename.status).toBe(200);
    expect(remoteChatRename.body.data.title).toBe('Peer 2 Remote Ops');

    const remoteChatPolicy = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.chats.policy`, {
      operationUuid: randomUUID(),
    });
    expect(remoteChatPolicy.status).toBe(200);

    const remoteChatDeleteNoConfirm = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/delete.chats.by_id`, {
      params: { id: remoteChatId },
      operationUuid: randomUUID(),
    });
    expect(remoteChatDeleteNoConfirm.status).toBe(400);
    expect(remoteChatDeleteNoConfirm.body.code).toBe('CONFIRMATION_REQUIRED');

    const remoteChatDeleteOk = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/delete.chats.by_id`, {
      params: { id: remoteChatId },
      targetResource: remoteChatId,
      confirmation: {
        installationId: peer2OnA.peerInstallationId,
        displayName: peer2OnA.displayName,
        targetResource: remoteChatId,
      },
      operationUuid: randomUUID(),
    });
    expect(remoteChatDeleteOk.status).toBe(200);

    // Skills & AI Agents remote read + stream ticket (mode: 'tool') enforcement
    const skillsOk = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.skills`, {
      operationUuid: randomUUID(),
    });
    expect(skillsOk.status).toBe(200);
    expect(Array.isArray(skillsOk.body.data.skills)).toBe(true);

    const agentsReach = await hostA.client.post(`/connect/peers/${peer2OnA.id}/operations/get.ai_agents`, {
      operationUuid: randomUUID(),
    });
    expect([200, 502, 503]).toContain(agentsReach.status);
    expect(agentsReach.body.code).not.toBe('PEER_SCOPE_DENIED');

    const badAgentStream = await hostA.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'terminal',
      params: { mode: 'tool', tool: 'unknown-cli-xyz' },
    });
    expect(badAgentStream.status).toBe(400);

    const agentToolTicket = await hostA.client.post(`/connect/peers/${peer2OnA.id}/stream-ticket`, {
      streamType: 'terminal',
      params: { mode: 'tool', tool: 'codex' },
    });
    expect(agentToolTicket.status, JSON.stringify(agentToolTicket.body)).toBe(200);
    expect(agentToolTicket.body.ticket).toBeTruthy();
  }, 180_000);
});
