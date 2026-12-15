// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { MemberWithPassword } from '@servix/types';
import { hashPassword } from 'better-auth/crypto';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { requireMemberToChange, temporaryPassword, toMemberRow } from '../shared/member-rules.js';

/**
 * POST /settings/members/:id/password — a person forgot their password: they get a new one to be handed over
 * (shown once), are signed out everywhere, and two-factor sign-in is switched off so a lost phone does not keep
 * them out. The main administrator's own way back in is `sudo servix reset-password` on the server.
 */
@Injectable()
export class ResetMemberPasswordCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(id: string): Promise<MemberWithPassword> {
    const member = await requireMemberToChange(this.db, id);
    const password = temporaryPassword();
    const hash = await hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.account.updateMany({ where: { userId: member.userId, providerId: 'credential' }, data: { password: hash } });
      if (!changed.count) await tx.account.create({ data: { userId: member.userId, accountId: member.userId, providerId: 'credential', password: hash } });
      await tx.session.deleteMany({ where: { userId: member.userId } });
      await tx.twoFactor.deleteMany({ where: { userId: member.userId } });
      await tx.user.update({ where: { id: member.userId }, data: { twoFactorEnabled: false } });
    });
    this.bus.emit('member.password_reset', { orgId: currentOrgId(), actor: currentActor(), userId: member.userId, name: member.user.name });
    return { ...toMemberRow(member), password };
  }
}
