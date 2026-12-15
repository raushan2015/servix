// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectOperationView } from '@servix/types';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { notFound } from '../../../core/errors/problem.js';
import { toOperationView } from '../shared/connect-mapper.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerOperationStatusCommand {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: AuthenticatedPeerContext, operationUuid: string): Promise<ConnectOperationView> {
    const row = await this.prisma.connectOperation.findUnique({
      where: {
        organizationId_role_operationUuid: {
          organizationId: ctx.identity.organizationId,
          role: 'destination',
          operationUuid,
        },
      },
    });
    if (!row || row.peerId !== ctx.peer.id) {
      throw notFound('Remote operation record not found on destination server');
    }
    return toOperationView(row);
  }
}
