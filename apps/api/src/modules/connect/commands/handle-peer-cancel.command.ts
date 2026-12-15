// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { PeerCancelRequestInput } from '@servix/validation';
import { Redis } from 'ioredis';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { notFound, problem } from '../../../core/errors/problem.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import { verifyEd25519 } from '../shared/connect-crypto.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

const MAX_SKEW_MS = 60_000;

@Injectable()
export class HandlePeerCancelCommand {
  private readonly memNonces = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly identityService: ConnectIdentityService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  private async claimCancelNonce(peerId: string, nonce: string): Promise<boolean> {
    const key = `connect:cancelnonce:${peerId}:${nonce}`;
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

  async execute(requestId: string, input: PeerCancelRequestInput): Promise<{ ok: true; status: string }> {
    const tsMs = Date.parse(input.timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_SKEW_MS) {
      throw problem(401, 'CANCEL_TIMESTAMP_EXPIRED', 'Cancel timestamp is outside the allowed window');
    }

    const identity = await this.identityService.getHostIdentity();
    if (!identity) throw problem(503, 'CONNECT_NOT_INITIALIZED', 'Servix Connect is not initialized');

    const request = await this.prisma.connectRequest.findFirst({
      where: {
        organizationId: identity.organizationId,
        direction: 'incoming',
        peerInstallationId: input.requesterInstallationId,
        OR: [{ id: requestId }, { remoteRequestId: requestId }],
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!request) throw notFound('Connection request not found');

    const msg = `servix-cancel-v1:${requestId}:${input.requesterInstallationId}:${input.timestamp}:${input.nonce}`;
    if (!verifyEd25519(request.peerPublicKey, msg, input.signature)) {
      throw problem(401, 'PEER_SIGNATURE_INVALID', 'Requester signature verification failed');
    }

    if (!(await this.claimCancelNonce(input.requesterInstallationId, input.nonce))) {
      throw problem(401, 'PEER_REPLAY_DETECTED', 'Cancel nonce has already been used');
    }

    if (['cancelled', 'rejected', 'expired'].includes(request.status)) {
      return { ok: true, status: request.status };
    }

    // If accept raced slightly ahead of cancel before mutual confirmation, tear down the unconfirmed trust.
    if (request.status === 'accepted' && !request.pendingSecretSealed) {
      throw problem(409, 'REQUEST_ALREADY_CONFIRMED', 'This connection has already completed mutual confirmation');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.connectRequest.update({
        where: { id: request.id },
        data: { status: 'cancelled', pendingSecretSealed: null, respondedAt: new Date() },
      });
      if (request.status === 'accepted') {
        const peer = await tx.connectPeer.findUnique({
          where: {
            organizationId_peerInstallationId: {
              organizationId: identity.organizationId,
              peerInstallationId: request.peerInstallationId,
            },
          },
        });
        if (peer) {
          await tx.connectPeerGrant.deleteMany({ where: { peerId: peer.id } });
          await tx.connectPeer.update({
            where: { id: peer.id },
            data: {
              trustStatus: 'revoked',
              availabilityStatus: 'offline',
              revokedAt: new Date(),
              peerSecretSealed: null,
              previousSecretSealed: null,
              previousSecretExpiresAt: null,
              pendingSecretSealed: null,
              pendingCredentialVersion: null,
              lastError: 'Request cancelled by requester before confirmation',
            },
          });
        }
      }
    });

    await this.recorder.record({
      orgId: identity.organizationId,
      peerInstallationId: request.peerInstallationId,
      peerName: request.peerDisplayName,
      kind: 'request_cancelled',
      detail: `${request.peerDisplayName} cancelled the connection request`,
      eventName: 'connect.request_cancelled',
      eventPayload: {
        requestId: request.id,
        peerInstallationId: request.peerInstallationId,
        peerName: request.peerDisplayName,
      },
    });

    return { ok: true, status: 'cancelled' };
  }
}
