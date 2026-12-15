// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import { requireMyChat } from '../shared/require-chat.js';

const TTL_SECONDS = 5 * 60;

/**
 * POST /chats/:id/attachments/:attachmentId/link — creates a short-lived one-use-window download URL
 * (300 s) so native mobile clients can open/download an attachment via the system browser.
 */
@Injectable()
export class CreateChatAttachmentLinkCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async execute(chatId: string, attachmentId: string): Promise<{ url: string }> {
    const chat = await requireMyChat(this.db, chatId);
    const qs = new URLSearchParams({ chatId: chat.id, attachmentId }).toString();
    await this.agent.get(`/v1/runtime/chat-files/meta?${qs}`);
    const token = randomBytes(24).toString('base64url');
    await this.redis.set(`chatattlink:${token}`, JSON.stringify({ chatId: chat.id, attachmentId }), 'EX', TTL_SECONDS);
    return { url: `/api/v1/public/chat-attachments/${token}` };
  }
}
