// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { can } from '@servix/permissions';
import type { ConnectPeerView } from '@servix/types';
import { currentContext } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { toPeerView } from '../shared/connect-mapper.js';

@Injectable()
export class ListPeersQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(): Promise<ConnectPeerView[]> {
    const ctx = currentContext();
    const hasAdminRead = Boolean(ctx.role && can(ctx.role, 'connect:read', { hostOwner: ctx.hostOwner === true }));

    if (hasAdminRead) {
      const rows = await this.db.connectPeer.findMany({
        orderBy: [{ trustStatus: 'asc' }, { displayName: 'asc' }],
        include: {
          grants: { select: { userId: true } },
          delegatedUser: { select: { id: true, email: true, name: true } },
        },
      });
      return rows.map(toPeerView);
    }

    if (!ctx.userId || ctx.hostOwner !== true) return [];
    const rows = await this.db.connectPeer.findMany({
      where: {
        trustStatus: 'trusted',
        grants: { some: { userId: ctx.userId } },
      },
      orderBy: [{ displayName: 'asc' }],
      include: {
        grants: { where: { userId: ctx.userId }, select: { userId: true } },
        delegatedUser: { select: { id: true, email: true, name: true } },
      },
    });
    return rows.map(toPeerView);
  }
}
