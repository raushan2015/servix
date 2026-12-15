// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { currentActor, currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { MeReadModel } from '../shared/me-read-model.js';

/**
 * GET /me/export — "Download My Data": everything stored about the caller as
 * JSON (profile, memberships, sessions, API-key metadata, notifications, own
 * activity). Secrets (password hash, key hashes, session tokens) are excluded.
 */
@Injectable()
export class ExportMyDataQuery {
  constructor(
    private readonly prisma: PrismaService,
    private readonly readModel: MeReadModel,
    private readonly bus: DomainEventBus,
  ) {}

  async run() {
    const { userId, organizationId } = currentContext();
    const [me, memberships, sessions, apiKeys, notifications, activity] = await Promise.all([
      this.readModel.get(),
      this.prisma.member.findMany({ where: { userId }, select: { role: true, title: true, createdAt: true, organization: { select: { name: true } } } }),
      this.prisma.session.findMany({ where: { userId }, select: { ipAddress: true, userAgent: true, createdAt: true, expiresAt: true } }),
      this.prisma.apiKey.findMany({ where: { userId }, select: { name: true, prefix: true, lastUsedAt: true, expiresAt: true, createdAt: true } }),
      this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.activity.findMany({ where: { actorType: 'user', actorId: userId }, orderBy: { createdAt: 'desc' }, take: 1000 }),
    ]);
    this.bus.emit('user.data_exported', { orgId: organizationId!, actor: currentActor(), userId: userId! });
    return { exportedAt: new Date().toISOString(), profile: me.user, organization: me.organization, memberships, sessions, apiKeys, notifications, activity };
  }
}
