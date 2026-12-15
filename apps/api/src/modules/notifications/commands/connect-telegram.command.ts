// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { TelegramChannel } from '@servix/types';
import type { ConnectTelegramInput } from '@servix/validation';
import { currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { mergePreferences } from '../../../core/database/preferences.js';
import { Telegram } from '../shared/telegram.js';

/** PUT /me/notifications/telegram — my notifications also go to Telegram, through a bot of my own. */
@Injectable()
export class ConnectTelegramCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: Telegram,
  ) {}

  async execute(input: ConnectTelegramInput): Promise<TelegramChannel> {
    const { userId } = currentContext();
    const stored = await this.telegram.connect(input.botToken, input.chatId, 'Servix is connected. Your notifications arrive here from now on, and the owner of the server can write here what should be done on it.');
    await mergePreferences(this.prisma, userId!, { telegram: stored });
    return { chatId: stored.chatId, bot: stored.bot };
  }
}
