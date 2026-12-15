// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ServiceItem } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { SERVICE_CATALOG } from '../shared/service-catalog.js';
import { toServiceItem } from '../shared/service-mapper.js';

const ORDER = Object.keys(SERVICE_CATALOG);

/** GET /systems/services — the registry, in architecture order (catalog), unknown services last. */
@Injectable()
export class ListServicesQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(): Promise<ServiceItem[]> {
    const rows = await this.db.service.findMany({ orderBy: { name: 'asc' } });
    const rank = (name: string) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length);
    return rows.sort((a, b) => rank(a.name) - rank(b.name)).map((r) => toServiceItem(r));
  }
}
