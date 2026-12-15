// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PeerPollRequestInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { notFound, problem } from '../../../core/errors/problem.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { verifyEd25519 } from '../shared/connect-crypto.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { HandshakeFinalizer } from '../shared/handshake-finalizer.js';

const MAX_SKEW_MS = 60_000;

@Injectable()
export class HandlePeerPollCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: SecretBox,
    private readonly identityService: ConnectIdentityService,
    private readonly finalizer: HandshakeFinalizer,
  ) {}

  async execute(requestId: string, input: PeerPollRequestInput) {
    const tsMs = Date.parse(input.timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_SKEW_MS) {
      throw problem(401, 'POLL_TIMESTAMP_EXPIRED', 'Poll timestamp is outside the allowed window');
    }

    const identity = await this.identityService.getHostIdentity();
    if (!identity) throw problem(503, 'CONNECT_NOT_INITIALIZED', 'Servix Connect is not initialized');

    const request = await this.prisma.connectRequest.findFirst({
      where: {
        id: requestId,
        organizationId: identity.organizationId,
        direction: 'incoming',
        peerInstallationId: input.requesterInstallationId,
      },
    });
    if (!request) throw notFound('Connection request not found');

    const msg = `servix-poll-v1:${request.id}:${input.requesterInstallationId}:${input.timestamp}:${input.nonce}`;
    if (!verifyEd25519(request.peerPublicKey, msg, input.signature)) {
      throw problem(401, 'PEER_SIGNATURE_INVALID', 'Requester signature verification failed');
    }

    if (request.status === 'pending_approval' && request.expiresAt <= new Date()) {
      await this.prisma.connectRequest.update({
        where: { id: request.id },
        data: { status: 'expired', respondedAt: new Date() },
      });
      return { status: 'expired' };
    }

    if (request.status === 'accepted' && request.pendingSecretSealed) {
      const peerSecret = this.secrets.open(request.pendingSecretSealed);
      const envelope = this.finalizer.buildAcceptEnvelope({
        identity,
        request,
        peerSecret,
        grantedScopes: request.grantedScopes,
      });
      return { status: 'accepted', envelope };
    }

    return { status: request.status };
  }
}
