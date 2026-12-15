// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ChatAttachment } from '@servix/types';
import { StepUpService } from '../../../core/auth/step-up.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { assertMayRead } from '../../server-files/shared/sensitive.js';
import { requireMyChat } from '../shared/require-chat.js';

/** POST /chats/:id/attachments/from-server — stages an existing server file into the chat's attachment workspace. */
@Injectable()
export class AttachServerFileCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
    private readonly stepUp: StepUpService,
  ) {}

  async execute(chatId: string, path: string): Promise<ChatAttachment> {
    const chat = await requireMyChat(this.db, chatId);
    await assertMayRead(this.stepUp, path);
    return this.agent.post<ChatAttachment>('/v1/runtime/chat-files/from-server', { chatId: chat.id, path });
  }
}
