// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeProtectionEventView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { mapProtectionEvent } from '../../shared/compute-mapper.js';

@Injectable()
export class ListComputeProtectionEventsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(limit = 50): Promise<ComputeProtectionEventView[]> {
    const rows = await this.db.computeProtectionEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Math.max(1, limit)),
    });
    return rows.map(mapProtectionEvent);
  }
}
