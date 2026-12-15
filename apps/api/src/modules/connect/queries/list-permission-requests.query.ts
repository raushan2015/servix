// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectPermissionRequestView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toPermissionRequestView } from '../shared/connect-mapper.js';
import { PermissionRequestSyncService } from '../shared/permission-request-sync.js';

@Injectable()
export class ListPermissionRequestsQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly sync: PermissionRequestSyncService,
  ) {}

  async run(): Promise<ConnectPermissionRequestView[]> {
    const orgId = currentOrgId();
    const now = new Date();
    await this.db.connectPermissionRequest.updateMany({
      where: { status: 'pending_approval', expiresAt: { lte: now } },
      data: { status: 'expired', decidedAt: now },
    });

    const pendingOutgoing = await this.db.connectPermissionRequest.findMany({
      where: { direction: 'outgoing', status: 'pending_approval' },
      include: { peer: true },
      take: 10,
    });

    if (pendingOutgoing.length > 0) {
      const identity = await this.identityService.ensureIdentity(orgId);
      await Promise.all(pendingOutgoing.map((reqRow) => this.sync.syncOutgoing(identity, reqRow)));
    }

    const rows = await this.db.connectPermissionRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { peer: { select: { peerInstallationId: true, displayName: true } } },
    });
    return rows.map(toPermissionRequestView);
  }
}
