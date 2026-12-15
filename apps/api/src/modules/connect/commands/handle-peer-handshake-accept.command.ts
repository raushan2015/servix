// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PeerHandshakeAcceptInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { notFound, problem } from '../../../core/errors/problem.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { HandshakeFinalizer } from '../shared/handshake-finalizer.js';

const MAX_SKEW_MS = 60_000;

@Injectable()
export class HandlePeerHandshakeAcceptCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly finalizer: HandshakeFinalizer,
  ) {}

  async execute(input: PeerHandshakeAcceptInput): Promise<{ ok: true }> {
    const tsMs = Date.parse(input.timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_SKEW_MS) {
      throw problem(401, 'HANDSHAKE_TIMESTAMP_EXPIRED', 'Handshake timestamp is outside the allowed window');
    }

    const identity = await this.identityService.getHostIdentity();
    if (!identity) throw problem(503, 'CONNECT_NOT_INITIALIZED', 'Servix Connect is not initialized');

    const request = await this.prisma.connectRequest.findFirst({
      where: {
        organizationId: identity.organizationId,
        direction: 'outgoing',
        peerInstallationId: input.peerInstallationId,
        OR: [{ remoteRequestId: input.remoteRequestId }, { id: input.remoteRequestId }],
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!request) throw notFound('Matching outgoing request not found');
    if (request.status === 'accepted') return { ok: true };
    if (request.status === 'cancelled') {
      throw problem(409, 'REQUEST_CANCELLED', 'Outgoing request has been cancelled by requester');
    }
    if (!['pending_approval', 'connecting'].includes(request.status)) {
      throw problem(409, 'REQUEST_NOT_PENDING', `Outgoing request is already ${request.status}`);
    }

    await this.finalizer.finalizeAcceptedOutgoing({
      identity,
      request,
      peerEphemeralPublicKey: input.peerEphemeralPublicKey,
      nonce: input.nonce,
      timestamp: input.timestamp,
      signature: input.signature,
      encryptedPayload: input.encryptedPayload,
    });

    return { ok: true };
  }
}
