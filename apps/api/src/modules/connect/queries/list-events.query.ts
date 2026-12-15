// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectEventView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { toEventView } from '../shared/connect-mapper.js';

@Injectable()
export class ListEventsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(limit: number): Promise<ConnectEventView[]> {
    const rows = await this.db.connectEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map(toEventView);
  }
}
