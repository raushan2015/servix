import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer } from '@servix/database';
import type { Request } from 'express';
import { Redis } from 'ioredis';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import {
  canonicalPeerSignatureInput,
  sha256Hex,
  verifyEd25519,
  verifyRequestHmac,
} from './connect-crypto.js';
import { ConnectEventRecorder } from './connect-event-recorder.js';

const MAX_SKEW_MS = 60_000;
const NONCE_TTL_S = 120;

export interface AuthenticatedPeerContext {
  identity: ConnectIdentity;
  peer: ConnectPeer;
  peerSecret: string;
  nonce: string;
}

export type PeerRequest = Request & { connectPeer?: AuthenticatedPeerContext };

/**
 * Guards authenticated machine-to-machine requests on `/connect/peer/*`.
 * Verifies replay nonce, timestamp skew, peer trust status, Ed25519 signature, and HMAC-SHA256.
 */
@Injectable()
export class PeerAuthGuard implements CanActivate {
  private readonly memoryNonces = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: SecretBox,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  private async claimNonce(peerId: string, nonce: string): Promise<boolean> {
    const key = `connect:nonce:${peerId}:${nonce}`;
    try {
      const ok = await this.redis.set(key, '1', 'EX', NONCE_TTL_S, 'NX');
      return ok === 'OK';
    } catch {
      const now = Date.now();
      for (const [k, exp] of this.memoryNonces) {
        if (exp <= now) this.memoryNonces.delete(k);
      }
      if (this.memoryNonces.has(key)) return false;
      this.memoryNonces.set(key, now + NONCE_TTL_S * 1000);
      return true;
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<PeerRequest>();
    const isRawStream = req.header('x-servix-raw-stream') === '1';
    const rawBody =
      req.method === 'GET' || req.method === 'HEAD' || isRawStream ? '' : JSON.stringify(req.body ?? {});
    const path = req.originalUrl.split('?')[0] ?? req.path;
    req.connectPeer = await this.verifyIncomingHeaders({
      method: req.method,
      path,
      rawBody,
      header: (name) => req.header(name),
    });
    return true;
  }

  /**
   * Reusable peer cryptographic header authentication for both Express HTTP routes and WebSocket upgrades.
   */
  async verifyIncomingHeaders(opts: {
    method: string;
    path: string;
    rawBody: string;
    header: (name: string) => string | undefined;
  }): Promise<AuthenticatedPeerContext> {
    const peerId = opts.header('x-servix-peer-id')?.trim();
    const targetId = opts.header('x-servix-target-id')?.trim();
    const timestamp = opts.header('x-servix-timestamp')?.trim();
    const nonce = opts.header('x-servix-nonce')?.trim();
    const signature = opts.header('x-servix-signature')?.trim();
    const hmac = opts.header('x-servix-hmac')?.trim();

    if (!peerId || !targetId || !timestamp || !nonce || !signature || !hmac) {
      throw problem(401, 'PEER_AUTH_MISSING', 'Missing peer authentication headers');
    }

    const tsMs = Date.parse(timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_SKEW_MS) {
      throw problem(401, 'PEER_TIMESTAMP_EXPIRED', 'Peer request timestamp is outside the allowed window');
    }

    const identity = await this.prisma.connectIdentity.findUnique({ where: { installationId: targetId } });
    if (!identity) {
      throw problem(404, 'CONNECT_IDENTITY_NOT_FOUND', 'Target installation identity was not found');
    }

    const freshNonce = await this.claimNonce(peerId, nonce);
    if (!freshNonce) {
      await this.recorder.record({
        orgId: identity.organizationId,
        peerInstallationId: peerId,
        kind: 'suspicious_attempt',
        detail: 'Rejected replayed peer request nonce',
        eventName: 'connect.suspicious_attempt',
        eventPayload: { source: peerId, reason: 'Replay nonce detected' },
      }).catch(() => undefined);
      throw problem(401, 'PEER_REPLAY_DETECTED', 'Replay nonce detected');
    }

    const peer = await this.prisma.connectPeer.findUnique({
      where: { organizationId_peerInstallationId: { organizationId: identity.organizationId, peerInstallationId: peerId } },
    });
    if (!peer) {
      throw problem(403, 'PEER_UNKNOWN', 'This peer is not connected');
    }
    if (peer.trustStatus !== 'trusted' || !peer.peerSecretSealed) {
      throw problem(403, 'PEER_REVOKED', 'This peer connection has been revoked');
    }

    const cleanPath = opts.path.split('?')[0] ?? opts.path;
    const canonical = canonicalPeerSignatureInput({
      method: opts.method,
      path: cleanPath,
      timestamp,
      nonce,
      peerId,
      targetId,
      bodyHash: sha256Hex(opts.rawBody),
    });

    if (!verifyEd25519(peer.publicKey, canonical, signature)) {
      await this.recorder.record({
        orgId: identity.organizationId,
        peerId: peer.id,
        peerInstallationId: peer.peerInstallationId,
        peerName: peer.displayName,
        kind: 'auth_failed',
        detail: 'Invalid peer Ed25519 signature',
        eventName: 'connect.auth_failed',
        eventPayload: { peerInstallationId: peer.peerInstallationId, peerName: peer.displayName, reason: 'Invalid Ed25519 signature' },
      }).catch(() => undefined);
      throw problem(401, 'PEER_SIGNATURE_INVALID', 'Peer signature verification failed');
    }

    const currentSecret = this.secrets.open(peer.peerSecretSealed);
    let matchedSecret = verifyRequestHmac(currentSecret, canonical, hmac) ? currentSecret : null;
    if (!matchedSecret && peer.pendingSecretSealed) {
      const pendingSecret = this.secrets.open(peer.pendingSecretSealed);
      if (verifyRequestHmac(pendingSecret, canonical, hmac)) {
        matchedSecret = pendingSecret;
        // Peer is already using the rotated secret we staged; promote it atomically.
        await this.prisma.connectPeer.update({
          where: { id: peer.id },
          data: {
            previousSecretSealed: peer.peerSecretSealed,
            previousSecretExpiresAt: new Date(Date.now() + 120_000),
            peerSecretSealed: peer.pendingSecretSealed,
            credentialVersion: peer.pendingCredentialVersion ?? peer.credentialVersion + 1,
            pendingSecretSealed: null,
            pendingCredentialVersion: null,
          },
        }).catch(() => undefined);
      }
    }
    if (!matchedSecret && peer.previousSecretSealed && peer.previousSecretExpiresAt && peer.previousSecretExpiresAt > new Date()) {
      const prevSecret = this.secrets.open(peer.previousSecretSealed);
      if (verifyRequestHmac(prevSecret, canonical, hmac)) matchedSecret = prevSecret;
    }

    if (!matchedSecret) {
      await this.recorder.record({
        orgId: identity.organizationId,
        peerId: peer.id,
        peerInstallationId: peer.peerInstallationId,
        peerName: peer.displayName,
        kind: 'auth_failed',
        detail: 'Invalid peer credential HMAC',
        eventName: 'connect.auth_failed',
        eventPayload: { peerInstallationId: peer.peerInstallationId, peerName: peer.displayName, reason: 'Invalid peer credential' },
      }).catch(() => undefined);
      throw problem(401, 'PEER_CREDENTIAL_INVALID', 'Peer credential verification failed');
    }

    return { identity, peer, peerSecret: matchedSecret, nonce };
  }
}
