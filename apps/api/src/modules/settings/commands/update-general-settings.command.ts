// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { GeneralSettings } from '@servix/types';
import type { GeneralSettingsInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { GetGeneralSettingsQuery } from '../queries/get-general-settings.query.js';

/** PUT /settings/general — the timezone drives "today"/"this month" in every report. */
@Injectable()
export class UpdateGeneralSettingsCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly bus: DomainEventBus,
    private readonly read: GetGeneralSettingsQuery,
  ) {}

  async execute(input: GeneralSettingsInput): Promise<GeneralSettings> {
    const organizationId = currentOrgId();
    const { timezone, ...value } = input;
    await this.db.$transaction([
      this.db.organization.update({ where: { id: organizationId }, data: { timezone } }),
      this.db.setting.upsert({
        where: { organizationId_key: { organizationId, key: 'general' } },
        create: { organizationId, key: 'general', value },
        update: { value },
      }),
    ]);
    this.bus.emit('settings.updated', { orgId: organizationId, actor: currentActor(), section: 'general', changes: Object.keys(input) });
    return this.read.run();
  }
}
