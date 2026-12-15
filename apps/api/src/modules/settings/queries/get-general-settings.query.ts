// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { GeneralSettings } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';

export const GENERAL_DEFAULTS: Omit<GeneralSettings, 'timezone'> = { language: 'en', dateFormat: 'MMM d, yyyy', weekStartsOn: 'monday', currency: 'USD' };

/** GET /settings/general — organization defaults (Setting "general" + Organization.timezone). */
@Injectable()
export class GetGeneralSettingsQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(): Promise<GeneralSettings> {
    const [org, row] = await Promise.all([
      this.db.organization.findUniqueOrThrow({ where: { id: currentOrgId() }, select: { timezone: true } }),
      this.db.setting.findFirst({ where: { key: 'general' } }),
    ]);
    return { ...GENERAL_DEFAULTS, ...((row?.value ?? {}) as Partial<GeneralSettings>), timezone: org.timezone };
  }
}
