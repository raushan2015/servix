// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';

/**
 * GET /settings/backup — "Export": the panel's settings, its services and recent activity as one JSON file.
 * Not a backup: accounts, conversations and the audit log are not in it, and nothing reads it back. The whole
 * database is copied by `servix backup` (Settings › Database › Copy now, once a day, before every update).
 */
@Injectable()
export class ExportBackupQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly bus: DomainEventBus,
  ) {}

  async run() {
    const organizationId = currentOrgId();
    const [organization, services, settings, activity] = await Promise.all([
      this.db.organization.findUniqueOrThrow({ where: { id: organizationId } }),
      this.db.service.findMany(),
      this.db.setting.findMany(),
      this.db.activity.findMany({ orderBy: { createdAt: 'desc' }, take: 5000 }),
    ]);
    const data = { services, settings, activity };
    const records = Object.values(data).reduce((a, list) => a + list.length, 0);
    await this.db.systemEvent.create({ data: { organizationId, kind: 'backup', title: 'Settings exported', detail: `${records} records`, severity: 'success' } });
    this.bus.emit('backup.exported', { orgId: organizationId, actor: currentActor(), records });
    return { format: 'servix-settings-export/v1', exportedAt: new Date().toISOString(), organization, ...data };
  }
}
