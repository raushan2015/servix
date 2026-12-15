// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { CompanyProfile } from '@servix/types';
import type { UpdateCompanyInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { toCompany } from '../shared/company-mapper.js';

/** PATCH /settings/company — Company Profile. Empty strings clear optional fields. */
@Injectable()
export class UpdateCompanyCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: UpdateCompanyInput): Promise<CompanyProfile> {
    const data = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v === '' ? null : v]));
    const org = await this.db.organization.update({ where: { id: currentOrgId() }, data });
    const changes = Object.keys(input);
    if (changes.length) this.bus.emit('organization.updated', { orgId: org.id, actor: currentActor(), changes });
    return toCompany(org);
  }
}
