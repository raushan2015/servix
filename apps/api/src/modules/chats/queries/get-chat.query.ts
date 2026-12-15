// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ChatDetail } from '@servix/types';
import { currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { toChatItem, toMessageItem } from '../shared/chat-mapper.js';
import { ChatModels } from '../shared/chat-models.js';
import { requireMyChat } from '../shared/require-chat.js';

/** GET /chats/:id — one conversation with its messages and the commands of each answer. */
@Injectable()
export class GetChatQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly models: ChatModels,
  ) {}

  async run(id: string): Promise<ChatDetail> {
    const chat = await requireMyChat(this.db, id);
    const messages = (await this.prisma.chatMessage.findMany({ where: { chatId: chat.id }, orderBy: { createdAt: 'desc' }, take: 300 })).reverse();
    const userName = currentContext().userName ?? 'You';
    return { ...toChatItem(chat, await this.models.ref(chat.tool, chat.model), null), messages: messages.map((m) => toMessageItem(m, userName)) };
  }
}
