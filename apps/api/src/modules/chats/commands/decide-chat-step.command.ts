// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import type { ChatMessageItem } from '@servix/types';
import { currentActor, currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { conflict, notFound } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import { Assistant } from '../shared/assistant.js';
import { toMessageItem } from '../shared/chat-mapper.js';
import { stepsOf } from '../shared/chat-steps.js';
import { requireMyChat } from '../shared/require-chat.js';
import { SendChatMessageCommand } from './send-chat-message.command.js';

/**
 * POST /chats/:id/messages/:messageId/steps/:stepId — my yes or no to a command an answer waits with (`stepId`
 * "all": every one of that answer). A yes runs the command now, as it was shown; a no leaves it. When nothing of
 * the answer waits any more, the assistant goes on from what was decided — unless everything was refused, which
 * needs no answer.
 */
@Injectable()
export class DecideChatStepCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly assistant: Assistant,
    private readonly send: SendChatMessageCommand,
    private readonly bus: DomainEventBus,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async execute(chatId: string, messageId: string, stepId: string, allow: boolean): Promise<{ message: ChatMessageItem; reply: ChatMessageItem | null }> {
    const chat = await requireMyChat(this.db, chatId);
    const ctx = currentContext();
    const userName = ctx.userName ?? 'You';
    const message = await this.prisma.chatMessage.findFirst({ where: { id: messageId, chatId: chat.id, role: 'assistant' } });
    if (!message) throw notFound('Message');
    if (message.status === 'pending') throw conflict('ANSWER_PENDING', 'The assistant is still answering — decide when it has finished');
    let steps = stepsOf(message.steps);
    const chosen = steps.filter((s) => s.state === 'waiting' && (stepId === 'all' || s.id === stepId));
    if (!chosen.length) throw conflict('NOT_WAITING', 'This command is not waiting for a decision any more');
    const job = { orgId: currentOrgId(), userId: ctx.userId!, userName, chatId: chat.id, channel: chat.channel };
    const put = async (id: string, next: (typeof steps)[number]) => {
      steps = steps.map((s) => (s.id === id ? next : s));
      await this.prisma.chatMessage.update({ where: { id: message.id }, data: { steps: steps as object[] } });
    };
    for (const step of chosen) {
      // One decision per command: a second click, a second device or Telegram arriving at the same moment finds it taken.
      if (!(await this.redis.set(`chat:step:${step.id}`, '1', 'EX', 3600, 'NX'))) continue;
      if (!allow) {
        await put(step.id, { ...step, state: 'denied' });
        this.bus.emit('chat.command_denied', { orgId: job.orgId, actor: currentActor(), chatId: chat.id, command: step.command.slice(0, 4_000), risk: step.risk, channel: chat.channel });
        continue;
      }
      // Marked first: a second click, or a second device, finds nothing waiting.
      await put(step.id, { ...step, state: 'running' });
      await put(step.id, await this.assistant.execute(job, step, true, 600));
    }
    const left = steps.some((s) => s.state === 'waiting');
    // Something ran on the person's yes: the assistant has output to go on with. All refused: there is nothing to add.
    const reply = !left && steps.some((s) => s.state === 'ran' && s.approved) ? await this.send.follow(chat.id) : null;
    if (!reply && steps.some((s) => s.state === 'ran' && s.approved)) {
      const collected = await this.assistant.collectAttachments(chat.id);
      if (collected.length > 0) {
        const merged = [...(Array.isArray(message.attachments) ? (message.attachments as object[]) : []), ...(collected as object[])];
        await this.prisma.chatMessage.update({ where: { id: message.id }, data: { attachments: merged } });
      }
    }
    const fresh = await this.prisma.chatMessage.findUniqueOrThrow({ where: { id: message.id } });
    return { message: toMessageItem(fresh, userName), reply };
  }
}
