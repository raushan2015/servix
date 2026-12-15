// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ChatAttachment, ChatMessageItem } from '@servix/types';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { conflict } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { AgentTools } from '../../ai-agents/shared/agent-tools.js';
import { attachmentsNote, conversation, stepsRecord, systemPrompt } from '../shared/assistant-prompt.js';
import { Assistant } from '../shared/assistant.js';
import { toMessageItem } from '../shared/chat-mapper.js';
import { ChatModels, DEFAULT_MODEL } from '../shared/chat-models.js';
import { ChatPolicy } from '../shared/chat-policy.js';
import { stepsOf } from '../shared/chat-steps.js';
import { requireMyChat } from '../shared/require-chat.js';

/** Turns of the conversation an answer is given to read. */
const HISTORY = 24;

/**
 * POST /chats/:id/messages — my message, and a pending answer that the AI agent of the chat writes on the server
 * (shared/assistant.ts). Also how an answer goes on after I decided on the commands it waited with (`follow`).
 */
@Injectable()
export class SendChatMessageCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly agent: HostAgentClient,
    private readonly models: ChatModels,
    private readonly tools: AgentTools,
    private readonly policy: ChatPolicy,
    private readonly assistant: Assistant,
  ) {}

  async execute(chatId: string, content: string, attachmentIds: string[] = []): Promise<ChatMessageItem[]> {
    const chat = await requireMyChat(this.db, chatId);
    const ctx = currentContext();
    const userName = ctx.userName ?? 'You';
    if (await this.prisma.chatMessage.findFirst({ where: { chatId: chat.id, status: 'pending' }, select: { id: true } })) throw conflict('ANSWER_PENDING', 'The assistant is still answering — wait for it, or stop it first');
    // A new message leaves the commands that waited behind: they were not approved, and are not run later.
    await this.expireWaiting(chat.id);
    let claimedDir: string | null = null;
    let claimedAttachments: ChatAttachment[] = [];
    if (attachmentIds.length > 0) {
      const res = await this.agent.post<{ dir: string; attachments: ChatAttachment[] }>('/v1/runtime/chat-files/claim', { chatId: chat.id, ids: attachmentIds });
      claimedDir = res.dir;
      claimedAttachments = res.attachments;
    }
    const mine = await this.prisma.chatMessage.create({ data: { chatId: chat.id, role: 'user', content, attachments: claimedAttachments as object[] } });
    // The first message names the conversation.
    if (chat.title === 'New chat') {
      const titleSource = content.trim() || claimedAttachments.map((a) => a.name).join(', ');
      if (titleSource) await this.db.chat.update({ where: { id: chat.id }, data: { title: titleSource.replace(/\s+/g, ' ').slice(0, 60) } });
    }
    const filesDir = claimedDir ?? (this.agent.configured ? (await this.agent.post<{ dir: string }>('/v1/runtime/chat-files/prepare', { chatId: chat.id }).catch(() => null))?.dir ?? null : null);
    const bodyText = content.trim() || 'See the attached files.';
    const filesSuffix = attachmentsNote(claimedAttachments, filesDir, 'Attached files');
    const closing = `${userName}:\n${bodyText}${filesSuffix}\n\nNow answer ${userName}'s last message.`;
    const reply = await this.answer(chat, closing, mine.id, filesDir, false);
    return [mine, reply].map((m) => toMessageItem(m, userName));
  }

  /** The answer after the person decided on every command an answer waited with. */
  async follow(chatId: string): Promise<ChatMessageItem> {
    const chat = await requireMyChat(this.db, chatId);
    const userName = currentContext().userName ?? 'You';
    const filesDir = this.agent.configured ? (await this.agent.post<{ dir: string }>('/v1/runtime/chat-files/prepare', { chatId: chat.id }).catch(() => null))?.dir ?? null : null;
    const closing = `${userName} has now decided on the commands you asked approval for: above, each one shows whether it ran (with its output) or was refused. Go on with what ${userName} asked for from there. Do not ask again for what was refused; say so if it means the job cannot be finished.`;
    return toMessageItem(await this.answer(chat, closing, null, filesDir, true), userName);
  }

  private async answer(chat: { id: string; tool: string | null; model: string | null; channel: string }, closing: string, exceptId: string | null, filesDir: string | null, isFollow: boolean) {
    const ctx = currentContext();
    const orgId = currentOrgId();
    const userName = ctx.userName ?? 'You';
    const picked = await this.models.pick(chat).catch(() => null);
    await this.db.chat.update({ where: { id: chat.id }, data: { lastMessageAt: new Date() } });
    if (!picked) {
      return this.prisma.chatMessage.create({ data: { chatId: chat.id, role: 'assistant', status: 'failed', content: 'No AI agent is signed in on this server yet. Install one and sign in under **AI › AI Agents**, then write again.' } });
    }
    const past = (await this.prisma.chatMessage.findMany({ where: { chatId: chat.id, status: 'done', ...(exceptId && { id: { not: exceptId } }) }, orderBy: { createdAt: 'desc' }, take: HISTORY, select: { role: true, content: true, steps: true, attachments: true } })).reverse();
    const reply = await this.prisma.chatMessage.create({ data: { chatId: chat.id, role: 'assistant', status: 'pending', model: `${picked.tool.key}/${picked.model}` } });
    const [policy, overview] = await Promise.all([this.policy.get(orgId), this.tools.overview().catch(() => null)]);
    const modelName = picked.model === DEFAULT_MODEL ? picked.tool.name : `${picked.tool.name} (${picked.model})`;
    const lastTurn = past.at(-1);
    const followRecord = isFollow && lastTurn?.role === 'assistant' ? stepsRecord(stepsOf(lastTurn.steps)) : '';
    const turnPrompt = followRecord ? `${followRecord}\n\n${closing}` : closing;
    this.assistant.start({
      orgId,
      userId: ctx.userId!,
      userName,
      chatId: chat.id,
      channel: chat.channel,
      messageId: reply.id,
      cliKey: picked.tool.key,
      model: picked.model === DEFAULT_MODEL ? undefined : picked.model,
      system: systemPrompt({ userName, modelName, channel: chat.channel, server: overview?.server ?? null, hostname: null, policy, filesDir }),
      prompt: past.length ? conversation(past, userName, closing, filesDir) : closing,
      turnPrompt,
      policy,
    });
    return reply;
  }

  private async expireWaiting(chatId: string) {
    const last = await this.prisma.chatMessage.findMany({ where: { chatId, role: 'assistant' }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, steps: true } });
    for (const m of last) {
      const steps = stepsOf(m.steps);
      if (!steps.some((s) => s.state === 'waiting')) continue;
      await this.prisma.chatMessage.update({ where: { id: m.id }, data: { steps: steps.map((s) => (s.state === 'waiting' ? { ...s, state: 'expired' as const } : s)) as object[] } });
    }
  }
}
