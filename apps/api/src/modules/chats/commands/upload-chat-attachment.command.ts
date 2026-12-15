// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ChatAttachment } from '@servix/types';
import type { Request } from 'express';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { requireMyChat } from '../shared/require-chat.js';

/** PUT /chats/:id/attachments — streams an image or file into the chat's attachment store & workspace folder. */
@Injectable()
export class UploadChatAttachmentCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
  ) {}

  async execute(chatId: string, name: string, mime: string | undefined, req: Request): Promise<ChatAttachment> {
    const chat = await requireMyChat(this.db, chatId);
    const qs = new URLSearchParams({ chatId: chat.id, name, ...(mime ? { mime } : {}) }).toString();
    return this.agent.upload<ChatAttachment>(`/v1/runtime/chat-files/upload?${qs}`, req);
  }
}
