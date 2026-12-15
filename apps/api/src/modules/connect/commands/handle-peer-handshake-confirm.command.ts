// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PeerHandshakeConfirmInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { notFound, problem } from '../../../core/errors/problem.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { verifyEd25519, verifyRequestHmac } from '../shared/connect-crypto.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

const MAX_SKEW_MS = 60_000;

@Injectable()
export class HandlePeerHandshakeConfirmCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: SecretBox,
    private readonly identityService: ConnectIdentityService,
  ) {}

  async execute(input: PeerHandshakeConfirmInput): Promise<{ ok: true }> {
    const tsMs = Date.parse(input.timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_SKEW_MS) {
      throw problem(401, 'HANDSHAKE_TIMESTAMP_EXPIRED', 'Confirmation timestamp expired');
    }

    const identity = await this.identityService.getHostIdentity();
    if (!identity) throw problem(503, 'CONNECT_NOT_INITIALIZED', 'Servix Connect is not initialized');

    const request = await this.prisma.connectRequest.findFirst({
      where: {
        id: input.requestId,
        organizationId: identity.organizationId,
        direction: 'incoming',
        peerInstallationId: input.requesterInstallationId,
      },
    });
    if (!request) throw notFound('Connection request not found');

    const peer = await this.prisma.connectPeer.findUnique({
      where: {
        organizationId_peerInstallationId: {
          organizationId: identity.organizationId,
          peerInstallationId: input.requesterInstallationId,
        },
      },
    });
    if (!peer || peer.trustStatus !== 'trusted' || !peer.peerSecretSealed) {
      throw problem(403, 'PEER_NOT_TRUSTED', 'Peer is not trusted');
    }

    const canonical = `servix-confirm-v1:${input.requestId}:${input.requesterInstallationId}:${identity.installationId}:${input.nonce}:${input.timestamp}`;
    if (!verifyEd25519(peer.publicKey, canonical, input.signature)) {
      throw problem(401, 'PEER_SIGNATURE_INVALID', 'Invalid confirmation signature');
    }
    const secret = this.secrets.open(peer.peerSecretSealed);
    if (!verifyRequestHmac(secret, canonical, input.hmac)) {
      throw problem(401, 'PEER_CREDENTIAL_INVALID', 'Invalid confirmation HMAC');
    }

    await this.prisma.connectRequest.update({
      where: { id: request.id },
      data: { pendingSecretSealed: null },
    });
    await this.prisma.connectPeer.update({
      where: { id: peer.id },
      data: { availabilityStatus: 'online', lastSeenAt: new Date() },
    });

    return { ok: true };
  }
}
