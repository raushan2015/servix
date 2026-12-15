// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, Logger } from '@nestjs/common';
import { telegramButton, telegramFromMarkdown, telegramNotice, telegramPlain, type Notice } from '@servix/events';
import { badRequest } from '../../../core/errors/problem.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';

/** What User.preferences keeps for a person's Telegram: their own bot (its token sealed) and the chat it writes to. */
export interface StoredTelegram {
  token: string;
  chatId: string;
  /** The bot's @name, for the profile page. */
  bot: string | null;
  /** The next message of the chat to read (chats/handlers/telegram-inbox.ts). */
  offset?: number;
}

/** A message someone wrote to a bot. */
export interface TelegramMessage {
  updateId: number;
  chatId: string;
  text: string;
}

interface TgAnswer<T> {
  ok: boolean;
  description?: string;
  result?: T;
}

/**
 * Notifications by Telegram, with the person's own bot (made with @BotFather
 * in a minute): no account of ours stands between them and their messages,
 * and nothing has to be reachable from the internet — the server only calls
 * out to api.telegram.org.
 */
@Injectable()
export class Telegram {
  private readonly log = new Logger('Telegram');

  constructor(private readonly box: SecretBox) {}

  private async call<T>(token: string, method: string, body?: Record<string, unknown>, timeoutMs = 15_000, signal?: AbortSignal): Promise<T> {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body ?? {}),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    const j = r ? ((await r.json().catch(() => null)) as TgAnswer<T> | null) : null;
    if (!j?.ok) throw new Error(j?.description ?? 'Telegram did not answer');
    return j.result as T;
  }

  /** Checks a bot token, finds the chat of whoever wrote to the bot last (unless one is given), and says hello there. */
  async connect(token: string, chatId: string | undefined, hello: string): Promise<StoredTelegram> {
    const me = await this.call<{ username?: string }>(token, 'getMe').catch(() => {
      throw badRequest('TELEGRAM_TOKEN', 'Telegram does not know this bot token. Copy it again from @BotFather.');
    });
    const bot = me.username ? `@${me.username}` : null;
    let chat = chatId;
    if (!chat) {
      const updates = await this.call<{ message?: { chat?: { id: number; type: string } } }[]>(token, 'getUpdates', { limit: 50, timeout: 0 }).catch(() => []);
      const last = updates.map((u) => u.message?.chat).findLast((c) => c?.type === 'private');
      if (!last) throw badRequest('TELEGRAM_NO_CHAT', `Open Telegram, send any message to ${bot ?? 'your bot'} (press Start), then press Connect again.`);
      chat = String(last.id);
    }
    // A private chat only: in a group, everyone in it could tell the server what to do.
    const kind = await this.call<{ type?: string }>(token, 'getChat', { chat_id: chat }).catch(() => null);
    if (kind && kind.type !== 'private') throw badRequest('TELEGRAM_CHAT_NOT_PRIVATE', 'Connect the bot in a private chat with you, not in a group or a channel: everyone there could write to the server.');
    await this.call(token, 'sendMessage', { chat_id: chat, text: hello }).catch((e: unknown) => {
      throw badRequest('TELEGRAM_CHAT', `The bot could not write to that chat: ${e instanceof Error ? e.message : String(e)}. Send it a message first (press Start).`);
    });
    return { token: this.box.seal(token), chatId: chat, bot };
  }

  /** Messages written to the bot from `offset` on; waits up to `seconds` for one to arrive. Without an offset: only where the chat stands now. */
  async read(t: StoredTelegram, offset: number | undefined, seconds: number, signal: AbortSignal): Promise<{ messages: TelegramMessage[]; next: number | undefined }> {
    type Update = { update_id: number; message?: { text?: string; chat?: { id: number; type?: string } } };
    const updates = await this.call<Update[]>(this.box.open(t.token), 'getUpdates', offset === undefined ? { offset: -1, timeout: 0 } : { offset, timeout: seconds, allowed_updates: ['message'] }, (seconds + 10) * 1000, signal);
    const next = updates.length ? updates.at(-1)!.update_id + 1 : offset;
    if (offset === undefined) return { messages: [], next: next ?? 0 };
    return { messages: updates.filter((u) => u.message?.text && u.message.chat?.type === 'private').map((u) => ({ updateId: u.update_id, chatId: String(u.message!.chat!.id), text: u.message!.text! })), next };
  }

  /**
   * One formatted message (Telegram's HTML). What Telegram refuses is sent again more simply — without the
   * button, then as plain text — so a mark it does not understand never costs the message.
   */
  private async formatted(token: string, chatId: string, html: string, button?: ReturnType<typeof telegramButton>, link?: string): Promise<void> {
    const base = { chat_id: chatId, link_preview_options: { is_disabled: true } };
    const withLink = link ? `${html}\n\n<a href="${link.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${link.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a>` : html;
    if (button) {
      const sent = await this.call(token, 'sendMessage', { ...base, text: html, parse_mode: 'HTML', reply_markup: button }).then(
        () => true,
        () => false,
      );
      if (sent) return;
    }
    await this.call(token, 'sendMessage', { ...base, text: withLink, parse_mode: 'HTML' }).catch(() => this.call(token, 'sendMessage', { ...base, text: telegramPlain(withLink) }));
  }

  /** What was written (an AI's answer, Markdown) into the person's chat, formatted, in pieces when it is long. Never throws. */
  async say(t: StoredTelegram, text: string): Promise<void> {
    const token = this.box.open(t.token);
    const pieces = telegramFromMarkdown(text);
    for (const html of pieces.length ? pieces : ['(empty answer)']) {
      await this.formatted(token, t.chatId, html).catch((e: unknown) => this.log.warn(`not delivered: ${e instanceof Error ? e.message : String(e)}`));
    }
  }

  /** "… is typing" in the chat, for a few seconds. */
  typing(t: StoredTelegram): Promise<void> {
    return this.call(this.box.open(t.token), 'sendChatAction', { chat_id: t.chatId, action: 'typing' }).then(
      () => undefined,
      () => undefined,
    );
  }

  /** One notification, with a button that opens it in Servix. Never throws: a message that cannot be delivered is not a reason to fail what caused it. */
  async send(t: StoredTelegram, notice: Notice): Promise<boolean> {
    try {
      await this.formatted(this.box.open(t.token), t.chatId, telegramNotice(notice), telegramButton(notice), notice.action?.url);
      return true;
    } catch (e) {
      this.log.warn(`not delivered: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }
  }
}
