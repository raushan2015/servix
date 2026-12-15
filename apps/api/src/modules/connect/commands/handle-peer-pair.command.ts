// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { APP_ORIGIN, type Auth } from '@servix/auth';
import type { PeerPairInput } from '@servix/validation';
import { Redis } from 'ioredis';
import { AUTH } from '../../../core/auth/auth.constants.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import {
  fingerprintFromPublicKey,
  openEnvelope,
  sha256Hex,
  verifyEd25519,
} from '../shared/connect-crypto.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { isProtocolCompatible } from '../shared/connect-mapper.js';

const MAX_SKEW_MS = 60_000;
const REQUEST_TTL_MS = 24 * 60 * 60_000;

interface PairSecretPayload {
  email?: string;
  password?: string;
  twoFactorCode?: string;
  pairingCode?: string;
  requestedScopes?: string[];
  requestId: string;
}

@Injectable()
export class HandlePeerPairCommand {
  private readonly memNonces = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly identityService: ConnectIdentityService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  private async claimPairNonce(peerId: string, nonce: string): Promise<boolean> {
    const key = `connect:pairnonce:${peerId}:${nonce}`;
    try {
      return (await this.redis.set(key, '1', 'EX', 120, 'NX')) === 'OK';
    } catch {
      const now = Date.now();
      for (const [k, exp] of this.memNonces) {
        if (exp <= now) this.memNonces.delete(k);
      }
      if (this.memNonces.has(key)) return false;
      this.memNonces.set(key, now + 120_000);
      return true;
    }
  }

  private async verifyAdminCredentials(orgId: string, email: string, password: string, twoFactorCode?: string): Promise<string> {
    const signInReq = new Request('http://127.0.0.1/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: APP_ORIGIN },
      body: JSON.stringify({ email, password }),
    });
    const signInRes = await this.auth.handler(signInReq);
    if (signInRes.status === 429) {
      throw problem(429, 'RATE_LIMITED', 'Too many failed sign-in attempts on remote server');
    }
    if (!signInRes.ok) {
      throw problem(401, 'PEER_AUTH_FAILED', 'Invalid administrator email or password on target server');
    }

    let body = (await signInRes.json().catch(() => ({}))) as {
      twoFactorRedirect?: boolean;
      user?: { id: string; email: string };
      token?: string;
    };

    if (body.twoFactorRedirect) {
      if (!twoFactorCode) {
        throw problem(401, 'TWO_FACTOR_REQUIRED', 'Two-factor authentication code is required for this administrator');
      }
      const rawSetCookie = signInRes.headers.getSetCookie?.() ?? [];
      const cookieHeader = rawSetCookie.map((c) => c.split(';')[0]).filter(Boolean).join('; ');
      const isTotp = /^\d{6}$/.test(twoFactorCode.trim());
      const tfPath = isTotp ? '/api/auth/two-factor/verify-totp' : '/api/auth/two-factor/verify-backup-code';
      const tfReq = new Request(`http://127.0.0.1${tfPath}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: APP_ORIGIN,
          ...(cookieHeader ? { cookie: cookieHeader } : {}),
        },
        body: JSON.stringify({ code: twoFactorCode.trim() }),
      });
      const tfRes = await this.auth.handler(tfReq);
      if (!tfRes.ok) {
        throw problem(401, 'PEER_AUTH_FAILED', 'Invalid two-factor authentication code');
      }
      body = (await tfRes.json().catch(() => ({}))) as typeof body;
    }

    // Immediately clean up the ephemeral Better Auth session; machine trust uses dedicated peer credentials.
    if (body.token) {
      await this.prisma.session.deleteMany({ where: { token: body.token } }).catch(() => undefined);
    }

    const userId = body.user?.id;
    if (!userId) {
      throw problem(401, 'PEER_AUTH_FAILED', 'Could not verify administrator identity');
    }

    const member = await this.prisma.member.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId } },
      select: { role: true },
    });
    if (!member || !['owner', 'admin'].includes(member.role)) {
      throw problem(403, 'PEER_AUTH_FAILED', 'Authenticated user must be an administrator of this Servix server');
    }

    return body.user?.email ?? email;
  }

  async execute(input: PeerPairInput): Promise<{ requestId: string; status: string; expiresAt: string }> {
    const tsMs = Date.parse(input.timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_SKEW_MS) {
      throw problem(401, 'PAIR_TIMESTAMP_EXPIRED', 'Pairing timestamp is outside the allowed window');
    }

    const identity = await this.identityService.getHostIdentity();
    if (!identity) {
      throw problem(503, 'CONNECT_NOT_INITIALIZED', 'Servix Connect is not initialized on this installation');
    }

    if (input.requesterInstallationId === identity.installationId) {
      throw problem(400, 'SELF_CONNECTION_NOT_ALLOWED', 'Cannot connect a Servix installation to itself');
    }

    if (!isProtocolCompatible(input.requesterProtocolVersion)) {
      await this.recorder.record({
        orgId: identity.organizationId,
        peerInstallationId: input.requesterInstallationId,
        peerName: input.requesterDisplayName,
        kind: 'protocol_incompatible',
        detail: `Rejected incompatible protocol version ${input.requesterProtocolVersion}`,
        eventName: 'connect.protocol_incompatible',
        eventPayload: {
          peerInstallationId: input.requesterInstallationId,
          peerName: input.requesterDisplayName,
          peerVersion: input.requesterProtocolVersion,
        },
      });
      throw problem(409, 'INCOMPATIBLE_PROTOCOL', `Incompatible Servix Connect protocol version: ${input.requesterProtocolVersion}`);
    }

    if (fingerprintFromPublicKey(input.requesterPublicKey) !== input.requesterFingerprint) {
      throw problem(400, 'PEER_IDENTITY_INVALID', 'Requester public key does not match its fingerprint');
    }

    const sigMsg = `servix-pair-v1:${input.requestId}:${input.requesterInstallationId}:${identity.installationId}:${input.nonce}:${input.timestamp}:${sha256Hex(input.encryptedPayload)}`;
    if (!verifyEd25519(input.requesterPublicKey, sigMsg, input.signature)) {
      await this.recorder.record({
        orgId: identity.organizationId,
        peerInstallationId: input.requesterInstallationId,
        peerName: input.requesterDisplayName,
        kind: 'suspicious_attempt',
        detail: 'Invalid Ed25519 signature on incoming pairing request',
        eventName: 'connect.suspicious_attempt',
        eventPayload: { source: input.requesterDisplayName, reason: 'Invalid Ed25519 signature on pair request' },
      });
      throw problem(401, 'PEER_SIGNATURE_INVALID', 'Requester signature verification failed');
    }

    if (!(await this.claimPairNonce(input.requesterInstallationId, input.nonce))) {
      throw problem(401, 'PEER_REPLAY_DETECTED', 'Pairing nonce has already been used');
    }

    let decrypted: PairSecretPayload;
    try {
      const aad = `${input.requesterInstallationId}:${identity.installationId}:${identity.fingerprint}:${input.nonce}:${input.requestId}`;
      const plain = openEnvelope({
        recipientKxPrivateKeyPem: this.identityService.unsealKxPrivateKey(identity),
        senderEphemeralPublicKeyB64: input.requesterEphemeralPublicKey,
        nonce: input.nonce,
        aad,
        encryptedPayload: input.encryptedPayload,
      });
      decrypted = JSON.parse(plain) as PairSecretPayload;
    } catch {
      throw problem(400, 'PAIR_ENVELOPE_INVALID', 'Could not decrypt pairing payload');
    }

    if (decrypted.requestId !== input.requestId) {
      throw problem(400, 'PAIR_ENVELOPE_INVALID', 'Request ID mismatch in encrypted envelope');
    }

    let adminVerified = false;
    let verifiedAdminEmail: string | null = null;
    try {
      if (decrypted.pairingCode) {
        const ok = await this.identityService.consumePairingCode(identity.organizationId, decrypted.pairingCode);
        if (!ok) throw problem(401, 'INVALID_PAIRING_CODE', 'Pairing code is invalid or has expired');
      } else if (decrypted.email && decrypted.password) {
        verifiedAdminEmail = await this.verifyAdminCredentials(
          identity.organizationId,
          decrypted.email.trim().toLowerCase(),
          decrypted.password,
          decrypted.twoFactorCode,
        );
        adminVerified = true;
      } else {
        throw problem(400, 'CREDENTIALS_REQUIRED', 'Missing administrator credentials or pairing code');
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Authentication failed';
      await this.recorder.record({
        orgId: identity.organizationId,
        peerInstallationId: input.requesterInstallationId,
        peerName: input.requesterDisplayName,
        kind: 'auth_failed',
        detail: `Incoming pairing auth failed from ${input.requesterDisplayName}: ${reason}`,
        eventName: 'connect.auth_failed',
        eventPayload: {
          peerInstallationId: input.requesterInstallationId,
          peerName: input.requesterDisplayName,
          reason,
        },
      });
      throw err;
    }

    // Idempotent duplicate handling: reuse active pending request for the same remoteRequestId or installation.
    const existing = await this.prisma.connectRequest.findFirst({
      where: {
        organizationId: identity.organizationId,
        direction: 'incoming',
        peerInstallationId: input.requesterInstallationId,
        status: 'pending_approval',
        expiresAt: { gt: new Date() },
      },
    });
    if (existing) {
      return {
        requestId: existing.id,
        status: existing.status,
        expiresAt: existing.expiresAt.toISOString(),
      };
    }

    const expiresAt = new Date(Date.now() + REQUEST_TTL_MS);
    const scopes = Array.isArray(decrypted.requestedScopes) && decrypted.requestedScopes.length
      ? decrypted.requestedScopes
      : ['monitoring:read'];

    const created = await this.prisma.connectRequest.create({
      data: {
        organizationId: identity.organizationId,
        direction: 'incoming',
        peerInstallationId: input.requesterInstallationId,
        peerDisplayName: input.requesterDisplayName,
        peerAddress: input.requesterAddress,
        peerPublicKey: input.requesterPublicKey,
        peerKxPublicKey: input.requesterKxPublicKey,
        peerFingerprint: input.requesterFingerprint,
        peerAppVersion: input.requesterAppVersion,
        peerProtocolVersion: input.requesterProtocolVersion,
        verifiedAdminEmail,
        adminVerified,
        requestedScopes: scopes,
        grantedScopes: [],
        transportSecurity: 'http_e2ee',
        status: 'pending_approval',
        remoteRequestId: input.requestId,
        expiresAt,
      },
    });

    await this.recorder.record({
      orgId: identity.organizationId,
      peerInstallationId: input.requesterInstallationId,
      peerName: input.requesterDisplayName,
      kind: 'request_received',
      detail: `Incoming connection request from ${input.requesterDisplayName} (${input.requesterAddress})`,
      eventName: 'connect.request_received',
      eventPayload: {
        requestId: created.id,
        peerInstallationId: input.requesterInstallationId,
        peerName: input.requesterDisplayName,
        peerAddress: input.requesterAddress,
        adminVerified,
      },
    });

    return {
      requestId: created.id,
      status: created.status,
      expiresAt: created.expiresAt.toISOString(),
    };
  }
}
