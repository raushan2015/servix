// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputePeerGrantView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { mapPeerGrant } from '../../shared/compute-mapper.js';

@Injectable()
export class ListComputePeerGrantsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(): Promise<ComputePeerGrantView[]> {
    const rows = await this.db.computePeerGrant.findMany({
      include: { peer: { select: { peerInstallationId: true, displayName: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapPeerGrant);
  }
}
