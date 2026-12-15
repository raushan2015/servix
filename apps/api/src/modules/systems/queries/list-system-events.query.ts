// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { SystemEventItem } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';

/** GET /systems/events — Recent System Activity, newest first. */
@Injectable()
export class ListSystemEventsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(limit: number): Promise<SystemEventItem[]> {
    const rows = await this.db.systemEvent.findMany({ orderBy: { createdAt: 'desc' }, take: limit });
    return rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, detail: r.detail, severity: r.severity as SystemEventItem['severity'], createdAt: r.createdAt.toISOString() }));
  }
}
