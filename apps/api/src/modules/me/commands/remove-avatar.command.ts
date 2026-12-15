// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Me } from '@servix/types';
import { currentActor, currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { MeReadModel } from '../shared/me-read-model.js';

/** DELETE /me/avatar — back to initials. Idempotent. */
@Injectable()
export class RemoveAvatarCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
    private readonly readModel: MeReadModel,
  ) {}

  async execute(): Promise<Me> {
    const { userId, organizationId } = currentContext();
    const { image } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { image: true } });
    if (image) {
      await this.prisma.user.update({ where: { id: userId }, data: { image: null } });
      this.bus.emit('user.avatar_changed', { orgId: organizationId!, actor: currentActor(), userId: userId!, removed: true });
    }
    return this.readModel.get();
  }
}
