// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PeerPermissionCancelFrameInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerPermissionCancelCommand {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: AuthenticatedPeerContext, input: PeerPermissionCancelFrameInput): Promise<{ ok: true }> {
    await this.prisma.connectPermissionRequest.updateMany({
      where: {
        organizationId: ctx.identity.organizationId,
        peerId: ctx.peer.id,
        direction: 'incoming',
        remoteRequestId: input.remoteRequestId,
        status: 'pending_approval',
      },
      data: {
        status: 'cancelled',
        decidedAt: new Date(),
      },
    });
    return { ok: true };
  }
}
