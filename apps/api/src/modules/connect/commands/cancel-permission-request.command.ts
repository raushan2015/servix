// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectPermissionRequestView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { conflict, notFound } from '../../../core/errors/problem.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toPermissionRequestView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';

@Injectable()
export class CancelPermissionRequestCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
  ) {}

  async execute(id: string): Promise<ConnectPermissionRequestView> {
    const orgId = currentOrgId();
    const row = await this.db.connectPermissionRequest.findFirst({
      where: { id },
      include: { peer: true },
    });
    if (!row) throw notFound('Permission request not found');
    if (row.direction !== 'outgoing') {
      throw conflict('INVALID_REQUEST_DIRECTION', 'Only outgoing permission requests can be cancelled by this server');
    }
    if (row.status !== 'pending_approval') {
      throw conflict('REQUEST_ALREADY_HANDLED', `This permission request is already ${row.status}`);
    }

    const updated = await this.db.connectPermissionRequest.update({
      where: { id: row.id },
      data: { status: 'cancelled', decidedAt: new Date() },
      include: { peer: { select: { peerInstallationId: true, displayName: true } } },
    });

    if (row.peer.trustStatus === 'trusted' && row.peer.peerSecretSealed && row.remoteRequestId) {
      const identity = await this.identityService.ensureIdentity(orgId);
      await this.peerClient
        .callTrustedPeer({
          identity,
          peer: row.peer,
          method: 'POST',
          path: '/api/v1/connect/peer/permission-requests/cancel',
          body: { remoteRequestId: row.remoteRequestId },
          timeoutMs: 4_000,
        })
        .catch(() => undefined);
    }

    return toPermissionRequestView(updated);
  }
}
