// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { requireMemberToChange } from '../shared/member-rules.js';

/** DELETE /settings/members/:id — the person's account is gone: they are signed out, and their API keys stop working. */
@Injectable()
export class RemoveMemberCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(id: string): Promise<void> {
    const member = await requireMemberToChange(this.db, id);
    // Sessions, sign-in methods, API keys and the membership go with the account.
    await this.prisma.user.delete({ where: { id: member.userId } });
    this.bus.emit('member.removed', { orgId: currentOrgId(), actor: currentActor(), userId: member.userId, name: member.user.name, email: member.user.email });
  }
}
