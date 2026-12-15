// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectOperationView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { toOperationView } from '../shared/connect-mapper.js';

@Injectable()
export class ListOperationsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(limit = 50): Promise<ConnectOperationView[]> {
    const rows = await this.db.connectOperation.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Math.max(1, limit)),
    });
    return rows.map(toOperationView);
  }
}
