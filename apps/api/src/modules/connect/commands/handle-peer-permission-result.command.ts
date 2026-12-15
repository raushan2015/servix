// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PeerPermissionDecisionFrameInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerPermissionResultCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(ctx: AuthenticatedPeerContext, input: PeerPermissionDecisionFrameInput): Promise<{ ok: true }> {
    const row = await this.prisma.connectPermissionRequest.findFirst({
      where: {
        organizationId: ctx.identity.organizationId,
        peerId: ctx.peer.id,
        direction: 'outgoing',
        remoteRequestId: input.remoteRequestId,
      },
    });
    if (!row) return { ok: true };

    const decidedAt = new Date(input.decidedAt);
    await this.prisma.$transaction(async (tx) => {
      await tx.connectPermissionRequest.update({
        where: { id: row.id },
        data: {
          status: input.status,
          approvedAccessLevel: input.approvedAccessLevel ?? null,
          grantedScopes: input.grantedScopes,
          decisionNote: input.decisionNote ?? null,
          decidedAt: Number.isFinite(decidedAt.getTime()) ? decidedAt : new Date(),
        },
      });
      if (input.status === 'approved' || input.status === 'partially_approved') {
        await tx.connectPeer.update({
          where: { id: ctx.peer.id },
          data: {
            outboundPermissions: [...new Set(input.grantedScopes)],
          },
        });
      }
    });

    await this.recorder.record({
      orgId: ctx.identity.organizationId,
      peerId: ctx.peer.id,
      peerInstallationId: ctx.peer.peerInstallationId,
      peerName: ctx.peer.displayName,
      kind: 'permission_decided',
      detail: `${ctx.peer.displayName} ${input.status.replace('_', ' ')} permission request (${input.grantedScopes.length} scopes)`,
      eventName: 'connect.permission_decided',
      eventPayload: {
        requestId: row.id,
        peerId: ctx.peer.id,
        peerInstallationId: ctx.peer.peerInstallationId,
        peerName: ctx.peer.displayName,
        status: input.status,
        grantedScopes: input.grantedScopes,
      },
    });

    return { ok: true };
  }
}
