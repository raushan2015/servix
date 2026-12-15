// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ChatListItem } from '@servix/types';
import { currentContext } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { attachmentsOf } from '../shared/chat-attachments.js';
import { toChatItem } from '../shared/chat-mapper.js';
import { ChatModels } from '../shared/chat-models.js';

/** GET /chats — my conversations, the latest first; `q` looks in titles and messages. */
@Injectable()
export class ListChatsQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly models: ChatModels,
  ) {}

  async run(q?: string): Promise<ChatListItem[]> {
    const chats = await this.db.chat.findMany({
      where: {
        userId: currentContext().userId!,
        archivedAt: null,
        ...(q && { OR: [{ title: { contains: q, mode: 'insensitive' as const } }, { messages: { some: { content: { contains: q, mode: 'insensitive' as const } } } }] }),
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 100,
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { content: true, attachments: true } } },
    });
    return Promise.all(
      chats.map(async (c) => {
        const last = c.messages[0];
        const previewText = last?.content.replace(/\s+/g, ' ').slice(0, 120) || attachmentsOf(last?.attachments).map((a) => a.name).join(', ').slice(0, 120) || null;
        return toChatItem(c, await this.models.ref(c.tool, c.model), previewText);
      }),
    );
  }
}
