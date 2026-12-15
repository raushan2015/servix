// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { CompanyProfile } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { toCompany } from '../shared/company-mapper.js';

/** GET /settings/company */
@Injectable()
export class GetCompanyQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(): Promise<CompanyProfile> {
    return toCompany(await this.db.organization.findUniqueOrThrow({ where: { id: currentOrgId() } }));
  }
}
