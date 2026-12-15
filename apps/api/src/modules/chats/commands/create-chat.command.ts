// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ChatDetail } from '@servix/types';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { toChatItem } from '../shared/chat-mapper.js';

/** POST /chats — a new, empty conversation. Who answers is decided when the first message is sent, unless chosen before. */
@Injectable()
export class CreateChatCommand {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async execute(channel: 'web' | 'telegram' = 'web'): Promise<ChatDetail> {
    const chat = await this.db.chat.create({ data: { organizationId: currentOrgId(), userId: currentContext().userId!, title: channel === 'telegram' ? 'Telegram' : 'New chat', channel } });
    return { ...toChatItem(chat, null, null), messages: [] };
  }
}
