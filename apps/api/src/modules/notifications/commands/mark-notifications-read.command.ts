// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';

/** POST /me/notifications/read — mark mine as read (the given ones, or all). */
@Injectable()
export class MarkNotificationsReadCommand {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ids?: string[]): Promise<{ updated: number }> {
    const r = await this.prisma.notification.updateMany({ where: { userId: currentContext().userId!, readAt: null, ...(ids && { id: { in: ids } }) }, data: { readAt: new Date() } });
    return { updated: r.count };
  }
}
