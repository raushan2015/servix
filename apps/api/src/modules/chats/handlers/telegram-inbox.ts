// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { can, type Role } from '@servix/permissions';
import type { ChatStep } from '@servix/types';
import { ENV, type Env } from '../../../config/env.js';
import { RequestContextStore } from '../../../core/context/request-context.js';
import { rememberTelegramOffset } from '../../../core/database/preferences.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { Telegram, type StoredTelegram } from '../../notifications/shared/telegram.js';
import { CreateChatCommand } from '../commands/create-chat.command.js';
import { DecideChatStepCommand } from '../commands/decide-chat-step.command.js';
import { SendChatMessageCommand } from '../commands/send-chat-message.command.js';
import { attachmentsOf } from '../shared/chat-attachments.js';
import { stepsOf } from '../shared/chat-steps.js';

const LOOK_MS = 30_000;
const WAIT_SECONDS = 25;
const ANSWER_MAX_MS = 35 * 60_000;
const YES = /^\s*(yes|y|ok|okay|allow|approve|go|run it|do it|✅|👍)\s*[.!]?\s*$/i;
const NO = /^\s*(no|n|deny|refuse|stop|cancel|don'?t|❌|👎)\s*[.!]?\s*$/i;
const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((r) => (signal.aborted ? r() : (setTimeout(r, ms), signal.addEventListener('abort', () => r(), { once: true }))));

/**
 * AI Chat from Telegram. Whoever connected a bot for their notifications (Profile › Notifications) can also
 * write to it: the message goes into their Telegram conversation of AI Chat — the page shows it too — the
 * assistant does what was asked on the server, and the answer comes back to Telegram. A command that waits for
 * approval is shown there, and "yes" or "no" decides it — one command per answer, the next one asked about after it. The server asks Telegram for new messages (long
 * polling), so nothing has to be reachable from the internet. Only the chat the person connected is listened to,
 * and only the owner of the server is answered.
 */
@Injectable()
export class TelegramInbox implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('TelegramInbox');
  private readonly stop = new AbortController();
  /** A listener per person, keyed by user id; the value says which bot and chat it listens to. */
  private readonly listening = new Map<string, { key: string; stop: AbortController }>();

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly telegram: Telegram,
    private readonly create: CreateChatCommand,
    private readonly send: SendChatMessageCommand,
    private readonly decide: DecideChatStepCommand,
  ) {}

  onApplicationBootstrap() {
    if (this.env.NODE_ENV === 'test') return;
    void this.watch();
  }

  onModuleDestroy() {
    this.stop.abort();
    for (const l of this.listening.values()) l.stop.abort();
  }

  /** People connect and disconnect their bots while the server runs: the listeners follow. */
  private async watch() {
    while (!this.stop.signal.aborted) {
      try {
        const users = await this.prisma.$queryRaw<{ id: string; telegram: StoredTelegram }[]>`select id, preferences->'telegram' as telegram from "user" where preferences ? 'telegram'`;
        const now = new Map(users.map((u) => [u.id, u.telegram]));
        for (const [userId, l] of this.listening) {
          const t = now.get(userId);
          if (t && `${t.token}:${t.chatId}` === l.key) continue;
          l.stop.abort();
          this.listening.delete(userId);
        }
        for (const [userId, t] of now) {
          if (this.listening.has(userId) || !t?.token || !t.chatId) continue;
          const stop = new AbortController();
          this.listening.set(userId, { key: `${t.token}:${t.chatId}`, stop });
          void this.listen(userId, t, AbortSignal.any([stop.signal, this.stop.signal]));
        }
      } catch (e) {
        this.log.warn(`could not look for connected bots: ${e instanceof Error ? e.message : String(e)}`);
      }
      await sleep(LOOK_MS, this.stop.signal);
    }
  }

  private async listen(userId: string, t: StoredTelegram, signal: AbortSignal) {
    let offset = t.offset;
    while (!signal.aborted) {
      try {
        const { messages, next } = await this.telegram.read(t, offset, WAIT_SECONDS, signal);
        if (next !== offset) {
          offset = next;
          await this.remember(userId, t, offset);
        }
        // Only the chat that was connected: a bot can be found and written to by anybody. One after the other: the second message may answer the first.
        for (const m of messages) if (m.chatId === t.chatId) await this.answer(userId, t, m.text, signal).catch((e: unknown) => this.log.warn(`message not answered: ${e instanceof Error ? e.message : String(e)}`));
      } catch (e) {
        if (signal.aborted) return;
        // A second reader of the same bot, a network break: wait a little and go on.
        this.log.warn(`reading failed: ${e instanceof Error ? e.message : String(e)}`);
        await sleep(15_000, signal);
      }
    }
  }

  /** Where the chat was read up to survives a restart, so no message is answered twice. Its own part of the preferences, written by itself: saving the Preferences page at the same moment cannot put an older place back. */
  private async remember(userId: string, t: StoredTelegram, offset: number | undefined) {
    if (offset !== undefined) await rememberTelegramOffset(this.prisma, userId, t.token, offset);
  }

  private async answer(userId: string, t: StoredTelegram, text: string, signal: AbortSignal) {
    if (/^\/start\b/.test(text)) return this.telegram.say(t, 'This is your Servix server. Write what you want done on it — "stop all running containers", "how full are the disks?" — and the assistant does it and reports back. Your notifications arrive here too.\n\n/new starts a fresh conversation.');
    const member = await this.prisma.member.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' }, include: { user: { select: { name: true, email: true } }, organization: { select: { hostOwner: true } } } });
    if (!member) return;
    // The same rule as on the page: the assistant acts as root, so only the owner of the server is answered.
    if (!can(member.role as Role, 'server:manage', { hostOwner: member.organization.hostOwner })) return this.telegram.say(t, 'Only the owner of this server can use AI Chat. Your notifications still arrive here.');
    const ctx = { requestId: `telegram:${userId}:${Date.now()}`, userId, userName: member.user.name, email: member.user.email, organizationId: member.organizationId, role: member.role as Role, hostOwner: member.organization.hostOwner };

    const pendingId = await RequestContextStore.run(ctx, async () => {
      let chat = await this.prisma.chat.findFirst({ where: { organizationId: member.organizationId, userId, channel: 'telegram', archivedAt: null }, orderBy: { lastMessageAt: 'desc' } });
      if (/^\/new\b/.test(text)) {
        if (chat) await this.prisma.chat.update({ where: { id: chat.id }, data: { archivedAt: new Date() } });
        await this.telegram.say(t, 'A new conversation. What should be done on the server?');
        return null;
      }
      const chatId = chat?.id ?? (await this.create.execute('telegram')).id;
      // "yes" / "no" while a command waits is the decision on it, not a new message — on one command, the first that
      // waits: a quick "ok" must not start three things at once. The next one is then shown and asked for by itself.
      const waiting = chat ? await this.waiting(chat.id) : null;
      if (waiting && (YES.test(text) || NO.test(text))) {
        const allow = YES.test(text);
        if (allow) await this.telegram.typing(t);
        const r = await this.decide.execute(chatId, waiting.messageId, waiting.stepId, allow);
        const decided = r.message.steps.find((s) => s.id === waiting.stepId);
        const next = r.message.steps.filter((s) => s.state === 'waiting');
        const said = allow && decided ? this.ran([decided]) : `Not run: \`${waiting.command.slice(0, 300)}\``;
        if (next.length) await this.telegram.say(t, `${said}\n\n${this.ask(next)}`);
        else if (!r.reply) await this.telegram.say(t, said);
        return r.reply?.id ?? null;
      }
      const sent = await this.send.execute(chatId, text.slice(0, 20_000));
      return sent.find((m) => m.role === 'assistant')?.id ?? null;
    });
    if (!pendingId) return;
    const until = Date.now() + ANSWER_MAX_MS;
    while (!signal.aborted && Date.now() < until) {
      const m = await this.prisma.chatMessage.findUnique({ where: { id: pendingId }, select: { status: true, content: true, steps: true, attachments: true } });
      if (!m) return;
      if (m.status !== 'pending') return this.telegram.say(t, this.withSteps(m.content, stepsOf(m.steps), attachmentsOf(m.attachments).map((a) => a.name)));
      await this.telegram.typing(t);
      await sleep(4_000, signal);
    }
  }

  /** The latest answer of the chat that still waits with a command, and the first command it waits with. */
  private async waiting(chatId: string): Promise<{ messageId: string; stepId: string; command: string } | null> {
    const last = await this.prisma.chatMessage.findFirst({ where: { chatId, role: 'assistant' }, orderBy: { createdAt: 'desc' }, select: { id: true, status: true, steps: true } });
    const first = last && last.status !== 'pending' ? stepsOf(last.steps).find((s) => s.state === 'waiting') : undefined;
    return last && first ? { messageId: last.id, stepId: first.id, command: first.command } : null;
  }

  /** The question about the command that is next: it by name, and how many wait behind it. */
  private ask(waiting: ChatStep[]): string {
    const [first, ...rest] = waiting;
    if (!first) return '';
    return `**Waiting for your approval${rest.length ? ` (1 of ${waiting.length})` : ''}:**\n\`${first.command.slice(0, 500)}\`${first.reason ? `\n${first.reason}` : ''}\n\nReply **yes** to run it, or **no**.${rest.length ? ` The ${rest.length === 1 ? 'other one is' : `other ${rest.length} are`} asked about after it.` : ''}`;
  }

  private ran(steps: ChatStep[]): string {
    return steps.map((s) => `\`${s.command.slice(0, 300)}\` — ${s.exitCode === 0 ? 'done' : `failed (exit ${s.exitCode})`}`).join('\n') || 'Done.';
  }

  /** The answer, with what was run under it and — set apart — what waits for a yes. */
  private withSteps(content: string, steps: ChatStep[], files: string[] = []): string {
    const ran = steps.filter((s) => s.state === 'ran');
    const waiting = steps.filter((s) => s.state === 'waiting');
    const parts = [content];
    if (files.length) parts.push(`_Files ready to download in AI Chat: ${files.join(', ')}_`);
    if (ran.length) parts.push(`_Commands run: ${ran.length}${ran.some((s) => s.exitCode !== 0) ? ` (${ran.filter((s) => s.exitCode !== 0).length} failed)` : ''}_`);
    if (waiting.length) parts.push(this.ask(waiting));
    return parts.join('\n\n');
  }
}
