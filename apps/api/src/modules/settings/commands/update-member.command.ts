// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { MemberRow } from '@servix/types';
import type { UpdateMemberInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { areasFor, assertMayGive, memberInclude, requireMemberToChange, toMemberRow } from '../shared/member-rules.js';

/** PATCH /settings/members/:id — another role, or other parts of My Server, for a person. It counts from their next click. */
@Injectable()
export class UpdateMemberCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(id: string, input: UpdateMemberInput): Promise<MemberRow> {
    const member = await requireMemberToChange(this.db, id);
    const role = input.role ?? member.role;
    assertMayGive(role);
    const areas = areasFor(role, input.areas ?? member.areas);
    const saved = await this.db.member.update({ where: { id: member.id }, data: { role, areas }, include: memberInclude });
    this.bus.emit('member.updated', { orgId: currentOrgId(), actor: currentActor(), userId: member.userId, name: member.user.name, role, areas });
    return toMemberRow(saved);
  }
}
