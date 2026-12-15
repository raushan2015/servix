// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { MemberWithPassword } from '@servix/types';
import type { AddMemberInput } from '@servix/validation';
import { hashPassword } from 'better-auth/crypto';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { areasFor, assertMayGive, memberInclude, temporaryPassword, toMemberRow } from '../shared/member-rules.js';

/**
 * POST /settings/members — the administrator gives someone an account on this server: who they are, their role,
 * and the parts of My Server they may open. The account gets a first password, shown once, to hand over; the
 * person changes it under Profile › Security. Nobody registers themselves (onboarding is for a new install).
 */
@Injectable()
export class AddMemberCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: AddMemberInput): Promise<MemberWithPassword> {
    assertMayGive(input.role);
    const organizationId = currentOrgId();
    const email = input.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
    const password = temporaryPassword();
    const hash = await hashPassword(password);
    const areas = areasFor(input.role, input.areas);
    const member = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { name: input.name, email, emailVerified: true } });
      await tx.account.create({ data: { userId: user.id, accountId: user.id, providerId: 'credential', password: hash } });
      return tx.member.create({ data: { organizationId, userId: user.id, role: input.role, areas }, include: memberInclude });
    });
    this.bus.emit('member.added', { orgId: organizationId, actor: currentActor(), userId: member.userId, name: input.name, email, role: input.role, areas });
    return { ...toMemberRow(member), password };
  }
}
