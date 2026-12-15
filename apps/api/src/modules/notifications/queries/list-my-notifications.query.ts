// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NotificationFeed } from '@servix/types';
import { EmailServer } from '../../../core/server-settings/email-server.js';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';

/** GET /me/notifications — my latest notifications and how many are unread. Always filtered by me. */
@Injectable()
export class ListMyNotificationsQuery {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailServer,
  ) {}

  async run(limit: number): Promise<NotificationFeed> {
    const where = { userId: currentContext().userId!, OR: [{ organizationId: currentOrgId() }, { organizationId: null }] };
    const [rows, unread] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit }),
      this.prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);
    return {
      items: rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, read: !!n.readAt, createdAt: n.createdAt.toISOString() })),
      unread,
      emailConfigured: this.email.configured(),
    };
  }
}
