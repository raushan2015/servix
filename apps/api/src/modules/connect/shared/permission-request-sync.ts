// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer, ConnectPermissionRequest } from '@servix/database';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { PeerClientService } from './peer-client.service.js';

@Injectable()
export class PermissionRequestSyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly peerClient: PeerClientService,
  ) {}

  async syncOutgoing(
    identity: ConnectIdentity,
    reqRow: ConnectPermissionRequest & { peer: ConnectPeer },
  ): Promise<ConnectPermissionRequest> {
    if (
      reqRow.direction !== 'outgoing' ||
      reqRow.status !== 'pending_approval' ||
      !reqRow.remoteRequestId ||
      reqRow.peer.trustStatus !== 'trusted' ||
      !reqRow.peer.peerSecretSealed
    ) {
      return reqRow;
    }

    try {
      const { data } = await this.peerClient.callTrustedPeer<{
        status: string;
        approvedAccessLevel?: string | null;
        grantedScopes?: string[];
        decisionNote?: string | null;
        decidedAt?: string | null;
      }>({
        identity,
        peer: reqRow.peer,
        method: 'POST',
        path: '/api/v1/connect/peer/permission-requests/poll',
        body: { remoteRequestId: reqRow.remoteRequestId },
        timeoutMs: 3_000,
      });

      if (data.status && data.status !== 'pending_approval') {
        const decidedAt = data.decidedAt ? new Date(data.decidedAt) : new Date();
        return await this.prisma.$transaction(async (tx) => {
          const updated = await tx.connectPermissionRequest.update({
            where: { id: reqRow.id },
            data: {
              status: data.status,
              approvedAccessLevel: data.approvedAccessLevel ?? null,
              grantedScopes: data.grantedScopes ?? [],
              decisionNote: data.decisionNote ?? null,
              decidedAt,
            },
          });
          if ((data.status === 'approved' || data.status === 'partially_approved') && data.grantedScopes) {
            await tx.connectPeer.update({
              where: { id: reqRow.peerId },
              data: { outboundPermissions: [...new Set(data.grantedScopes)] },
            });
          }
          return updated;
        });
      }
    } catch {
      /* peer offline; try again on next poll */
    }
    return reqRow;
  }
}
