import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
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
    return { status: res.status, body: text ? (json ? JSON.parse(text) : text) : undefined };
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
  });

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
  });
});
