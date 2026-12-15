// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { requireMyChat } from '../shared/require-chat.js';

/** GET /chats/:id/attachments/:attachmentId — streams an uploaded or agent-produced attachment. */
@Injectable()
export class DownloadChatAttachmentQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
  ) {}

  async run(chatId: string, attachmentId: string, inline: boolean, res: Response): Promise<void> {
    const chat = await requireMyChat(this.db, chatId);
    const qs = new URLSearchParams({ chatId: chat.id, attachmentId, inline: inline ? '1' : '0' }).toString();
    await this.agent.download(`/v1/runtime/chat-files/download?${qs}`, res);
  }
}
