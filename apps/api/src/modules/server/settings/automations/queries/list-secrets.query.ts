// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationSecretMeta } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';

/** GET /server/automations/secrets — list secret metadata (never returns secret values). */
@Injectable()
export class ListSecretsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(): Promise<AutomationSecretMeta[]> {
    const rows = await this.db.automationSecret.findMany({ orderBy: { name: 'asc' } });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      scope: r.scope === 'automation' ? 'automation' : 'global',
      automationId: r.automationId,
      createdBy: r.createdById,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }
}
