// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { dropPreference } from '../../../core/database/preferences.js';

/** DELETE /me/notifications/telegram — forget my bot; nothing more is sent there. */
@Injectable()
export class DisconnectTelegramCommand {
  constructor(private readonly prisma: PrismaService) {}

  async execute(): Promise<void> {
    const { userId } = currentContext();
    await dropPreference(this.prisma, userId!, 'telegram');
  }
}
