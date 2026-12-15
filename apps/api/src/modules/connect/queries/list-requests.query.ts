// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectRequestView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toRequestView } from '../shared/connect-mapper.js';
import { HandshakeFinalizer } from '../shared/handshake-finalizer.js';

@Injectable()
export class ListRequestsQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly finalizer: HandshakeFinalizer,
  ) {}

  async run(): Promise<ConnectRequestView[]> {
    const now = new Date();
    await this.db.connectRequest.updateMany({
      where: { status: { in: ['connecting', 'pending_approval'] }, expiresAt: { lte: now } },
      data: { status: 'expired', respondedAt: now },
    });

    const rows = await this.db.connectRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const pendingOutgoing = rows.filter((r) => r.direction === 'outgoing' && r.status === 'pending_approval' && r.remoteRequestId);
    if (pendingOutgoing.length) {
      const identity = await this.identityService.ensureIdentity(currentOrgId());
      const synced = await Promise.all(pendingOutgoing.map((r) => this.finalizer.syncOutgoingRequest(identity, r)));
      const byId = new Map(synced.map((r) => [r.id, r]));
      return rows.map((r) => toRequestView(byId.get(r.id) ?? r));
    }

    return rows.map(toRequestView);
  }
}
