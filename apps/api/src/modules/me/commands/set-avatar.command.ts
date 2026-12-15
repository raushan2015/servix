// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Me } from '@servix/types';
import { currentActor, currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { MeReadModel } from '../shared/me-read-model.js';

/**
 * PUT /me/avatar — stores the (browser-resized, ≤400 px) image as a data URL in the person's own row: a server
 * with a handful of accounts needs no file store for it, and the size is capped (avatarSchema).
 */
@Injectable()
export class SetAvatarCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
    private readonly readModel: MeReadModel,
  ) {}

  async execute(dataUrl: string): Promise<Me> {
    const { userId, organizationId } = currentContext();
    await this.prisma.user.update({ where: { id: userId }, data: { image: dataUrl } });
    this.bus.emit('user.avatar_changed', { orgId: organizationId!, actor: currentActor(), userId: userId!, removed: false });
    return this.readModel.get();
  }
}
