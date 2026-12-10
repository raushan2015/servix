import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerRevokeCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(ctx: AuthenticatedPeerContext, reason?: string): Promise<{ ok: true }> {
    await this.prisma.$transaction(async (tx) => {
      await tx.connectPeerGrant.deleteMany({ where: { peerId: ctx.peer.id } });
      await tx.connectPeer.update({
        where: { id: ctx.peer.id },
        data: {
          trustStatus: 'revoked',
          availabilityStatus: 'offline',
          revokedAt: new Date(),
          peerSecretSealed: null,
          pendingSecretSealed: null,
          pendingCredentialVersion: null,
          previousSecretSealed: null,
          previousSecretExpiresAt: null,
          lastError: reason || 'Revoked by remote server',
        },
      });
    });

    await this.recorder.record({
      orgId: ctx.identity.organizationId,
      peerId: ctx.peer.id,
      peerInstallationId: ctx.peer.peerInstallationId,
      peerName: ctx.peer.displayName,
      kind: 'peer_revoked',
      detail: `${ctx.peer.displayName} revoked the connection`,
      eventName: 'connect.peer_revoked',
      eventPayload: {
        peerId: ctx.peer.id,
        peerInstallationId: ctx.peer.peerInstallationId,
        peerName: ctx.peer.displayName,
        reason: reason || 'Revoked by remote server',
      },
    });

    return { ok: true };
  }
}
