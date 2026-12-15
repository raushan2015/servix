// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { Redis } from 'ioredis';
import { notFound } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { REDIS } from '../../../core/redis/redis.module.js';

/** GET /public/chat-attachments/:token — streams a chat attachment behind a short-lived download token. */
@Injectable()
export class PublicChatAttachmentQuery {
  constructor(
    private readonly agent: HostAgentClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async run(token: string, res: Response): Promise<void> {
    const raw = await this.redis.get(`chatattlink:${token}`);
    if (!raw) throw notFound('Attachment link');
    let payload: { chatId?: string; attachmentId?: string };
    try {
      payload = JSON.parse(raw) as typeof payload;
    } catch {
      throw notFound('Attachment link');
    }
    if (!payload.chatId || !payload.attachmentId) throw notFound('Attachment link');
    const qs = new URLSearchParams({ chatId: payload.chatId, attachmentId: payload.attachmentId, inline: '0' }).toString();
    await this.agent.download(`/v1/runtime/chat-files/download?${qs}`, res);
  }
}
