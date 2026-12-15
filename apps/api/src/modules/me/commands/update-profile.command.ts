// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Me } from '@servix/types';
import type { UpdateProfileInput } from '@servix/validation';
import { currentActor, currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { MeReadModel } from '../shared/me-read-model.js';

/** PATCH /me — Personal / Professional information. The job title is per organization (Member.title). */
@Injectable()
export class UpdateProfileCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
    private readonly readModel: MeReadModel,
  ) {}

  async execute(input: UpdateProfileInput): Promise<Me> {
    const { userId, organizationId } = currentContext();
    const { title, ...profile } = input;
    const empty = (v: string | null | undefined) => (v === '' ? null : v);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          ...profile,
          website: empty(profile.website),
          linkedin: empty(profile.linkedin),
          github: empty(profile.github),
          ...(title !== undefined && { title }),
        },
      }),
      ...(title !== undefined
        ? [this.prisma.member.update({ where: { organizationId_userId: { organizationId: organizationId!, userId: userId! } }, data: { title } })]
        : []),
    ]);
    const changes = Object.keys(input);
    if (changes.length) this.bus.emit('user.profile_updated', { orgId: organizationId!, actor: currentActor(), userId: userId!, changes });
    return this.readModel.get();
  }
}
