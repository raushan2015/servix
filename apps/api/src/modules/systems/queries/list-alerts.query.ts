// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';

/** GET /systems/alerts — unresolved, newest first. */
@Injectable()
export class ListAlertsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  run() {
    return this.db.alert.findMany({ where: { resolvedAt: null }, orderBy: { createdAt: 'desc' } });
  }
}
