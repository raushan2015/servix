// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { currentActor, currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { notFound } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';

/** DELETE /me/api-keys/:id — the key stops working immediately. */
@Injectable()
export class RevokeApiKeyCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(id: string): Promise<void> {
    const { userId, organizationId } = currentContext();
    const key = await this.prisma.apiKey.findFirst({ where: { id, userId } });
    if (!key) throw notFound('API key');
    await this.prisma.apiKey.delete({ where: { id } });
    this.bus.emit('api_key.revoked', { orgId: organizationId!, actor: currentActor(), userId: userId!, keyId: id, name: key.name });
  }
}
