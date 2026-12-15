// Author: RAUSHAN KUMAR CHAUDHARY
import { revokePeerReservations } from '../../compute/reservations/revoke-peer-reservations.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';
import { PeerStreamRegistryService } from '../streaming/peer-stream-registry.service.js';

@Injectable()
export class HandlePeerRevokeCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly streamRegistry: PeerStreamRegistryService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(ctx: AuthenticatedPeerContext, reason?: string): Promise<{ ok: true }> {
    this.streamRegistry.terminateByPeer(ctx.peer.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_contribution_policy WHERE "organizationId" = ${ctx.identity.organizationId} FOR UPDATE`;
      await tx.computePeerGrant.updateMany({
        where: { organizationId: ctx.identity.organizationId, peerId: ctx.peer.id },
        data: { enabled: false, revokedAt: new Date() },
      });
      await revokePeerReservations(tx, ctx.identity.organizationId, ctx.peer.peerInstallationId);
      await tx.connectPeerGrant.deleteMany({ where: { peerId: ctx.peer.id } });
      await tx.connectPermissionRequest.updateMany({
        where: { peerId: ctx.peer.id, status: 'pending_approval' },
        data: { status: 'cancelled', decidedAt: new Date() },
      });
      await tx.connectPeer.update({
        where: { id: ctx.peer.id },
        data: {
          trustStatus: 'revoked',
          availabilityStatus: 'offline',
          revokedAt: new Date(),
          delegatedUserId: null,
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
