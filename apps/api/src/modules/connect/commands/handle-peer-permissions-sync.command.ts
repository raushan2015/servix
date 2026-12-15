// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PeerPermissionsSyncFrameInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerPermissionsSyncCommand {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: AuthenticatedPeerContext, input: PeerPermissionsSyncFrameInput): Promise<{ ok: true }> {
    await this.prisma.connectPeer.update({
      where: { id: ctx.peer.id },
      data: {
        outboundPermissions: [...new Set(input.grantedScopes)],
      },
    });
    return { ok: true };
  }
}
