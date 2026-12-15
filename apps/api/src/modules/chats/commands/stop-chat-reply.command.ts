// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { notFound } from '../../../core/errors/problem.js';
import { Assistant } from '../shared/assistant.js';
import { requireMyChat } from '../shared/require-chat.js';

/** POST /chats/:id/messages/:messageId/stop — stop an answer that is being written. A command already started on the server finishes. */
@Injectable()
export class StopChatReplyCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly assistant: Assistant,
  ) {}

  async execute(chatId: string, messageId: string): Promise<void> {
    const chat = await requireMyChat(this.db, chatId);
    const message = await this.prisma.chatMessage.findFirst({ where: { id: messageId, chatId: chat.id, role: 'assistant' }, select: { id: true, status: true, content: true } });
    if (!message) throw notFound('Message');
    if (message.status !== 'pending' || this.assistant.stop(message.id)) return;
    // Nothing is writing it (the API restarted meanwhile): it is closed here.
    await this.prisma.chatMessage.update({ where: { id: message.id }, data: { status: 'failed', content: `${message.content ? `${message.content}\n\n` : ''}_Stopped._` } });
  }
}
