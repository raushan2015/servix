// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PeerPermissionPollFrameInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { notFound } from '../../../core/errors/problem.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerPermissionPollCommand {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: AuthenticatedPeerContext, input: PeerPermissionPollFrameInput) {
    const row = await this.prisma.connectPermissionRequest.findFirst({
      where: {
        organizationId: ctx.identity.organizationId,
        peerId: ctx.peer.id,
        direction: 'incoming',
        remoteRequestId: input.remoteRequestId,
      },
    });
    if (!row) throw notFound('Permission request not found');

    let status = row.status;
    if (status === 'pending_approval' && row.expiresAt <= new Date()) {
      await this.prisma.connectPermissionRequest.update({
        where: { id: row.id },
        data: { status: 'expired', decidedAt: new Date() },
      });
      status = 'expired';
    }

    return {
      remoteRequestId: input.remoteRequestId,
      status,
      approvedAccessLevel: row.approvedAccessLevel,
      grantedScopes: row.grantedScopes,
      decisionNote: row.decisionNote,
      decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    };
  }
}
