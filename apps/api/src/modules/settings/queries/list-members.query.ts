// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { MemberRow } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { memberInclude, toMemberRow } from '../shared/member-rules.js';

/** GET /settings/members — Users & Roles. */
@Injectable()
export class ListMembersQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(): Promise<MemberRow[]> {
    const rows = await this.db.member.findMany({ orderBy: { createdAt: 'asc' }, include: memberInclude });
    return rows.map(toMemberRow);
  }
}
