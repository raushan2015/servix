// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { Assistant } from '../shared/assistant.js';
import { requireMyChat } from '../shared/require-chat.js';

/**
 * DELETE /chats/:id — delete a conversation: its messages and the output of its commands go with it, now. An
 * answer still being written is stopped first. What was done on the server stays in the audit log.
 */
@Injectable()
export class ArchiveChatCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly assistant: Assistant,
    private readonly agent: HostAgentClient,
  ) {}

  async execute(id: string): Promise<void> {
    const chat = await requireMyChat(this.db, id);
    const writing = await this.prisma.chatMessage.findMany({ where: { chatId: chat.id, status: 'pending' }, select: { id: true } });
    for (const m of writing) this.assistant.stop(m.id);
    if (this.agent.configured) void this.agent.post('/v1/runtime/chat-files/cleanup', { chatId: chat.id }, 15_000).catch(() => undefined);
    await this.prisma.chat.delete({ where: { id: chat.id } });
  }
}
