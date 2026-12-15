// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectOperationView } from '@servix/types';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { notFound, problem } from '../../../core/errors/problem.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toOperationView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';

@Injectable()
export class QueryRemoteOperationStatusQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
  ) {}

  async run(peerId: string, operationUuid: string): Promise<ConnectOperationView> {
    const ctx = currentContext();
    const orgId = currentOrgId();
    if (!ctx.hostOwner) throw problem(403, 'FORBIDDEN', 'Host-owner workspace required');

    const peer = await this.db.connectPeer.findFirst({ where: { id: peerId } });
    if (!peer) throw notFound('Connected server not found');

    const originRow = await this.prisma.connectOperation.findUnique({
      where: {
        organizationId_role_operationUuid: {
          organizationId: orgId,
          role: 'origin',
          operationUuid,
        },
      },
    });

    if (peer.trustStatus !== 'trusted' || !peer.peerSecretSealed) {
      if (originRow) return toOperationView(originRow);
      throw problem(403, 'PEER_REVOKED', 'Peer connection is revoked');
    }

    const identity = await this.identityService.ensureIdentity(orgId);
    try {
      const { data } = await this.peerClient.callTrustedPeer<ConnectOperationView>({
        identity,
        peer,
        method: 'POST',
        path: '/api/v1/connect/peer/operations/status',
        body: { operationUuid },
        timeoutMs: 6_000,
      });

      if (originRow && data.status !== originRow.status) {
        const reconciled = await this.prisma.connectOperation.update({
          where: { id: originRow.id },
          data: {
            status: data.status,
            responseStatus: data.responseStatus,
            errorCode: data.errorCode,
            errorMessage: data.errorMessage,
            completedAt: data.completedAt ? new Date(data.completedAt) : null,
          },
        });
        return toOperationView(reconciled);
      }
      return data;
    } catch (err) {
      if (originRow) return toOperationView(originRow);
      throw err;
    }
  }
}
