// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ChatListItem } from '@servix/types';
import type { UpdateChatInput } from '@servix/validation';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { toChatItem } from '../shared/chat-mapper.js';
import { ChatModels, DEFAULT_MODEL } from '../shared/chat-models.js';
import { requireMyChat } from '../shared/require-chat.js';

/** PATCH /chats/:id — rename the conversation, or choose which AI agent and model answer from now on. */
@Injectable()
export class UpdateChatCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly models: ChatModels,
  ) {}

  async execute(id: string, input: UpdateChatInput): Promise<ChatListItem> {
    const chat = await requireMyChat(this.db, id);
    if (input.model) await this.models.require(input.model.tool);
    const next = await this.db.chat.update({
      where: { id: chat.id },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.model !== undefined && { tool: input.model?.tool ?? null, model: input.model && input.model.model !== DEFAULT_MODEL ? input.model.model : null }),
      },
    });
    return toChatItem(next, await this.models.ref(next.tool, next.model), null);
  }
}
