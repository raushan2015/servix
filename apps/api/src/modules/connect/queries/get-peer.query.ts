// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectPeerView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { notFound } from '../../../core/errors/problem.js';
import { toPeerView } from '../shared/connect-mapper.js';

@Injectable()
export class GetPeerQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(id: string): Promise<ConnectPeerView> {
    const row = await this.db.connectPeer.findFirst({
      where: { id },
      include: {
        grants: { select: { userId: true } },
        delegatedUser: { select: { id: true, email: true, name: true } },
      },
    });
    if (!row) throw notFound('Peer server not found');
    return toPeerView(row);
  }
}
