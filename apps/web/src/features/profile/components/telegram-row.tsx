// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { TelegramChannel } from '@servix/types';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useConnectTelegram } from '../api/actions/use-connect-telegram';
import { useDisconnectTelegram } from '../api/actions/use-disconnect-telegram';
import { t } from '@/lib/i18n';

/**
 * Telegram as a channel for my notifications, through a bot of my own: the
 * three steps to make one, the token field, and — once connected — where the
 * messages go and a way to stop them.
 */
export function TelegramRow({ channel }: { channel: TelegramChannel | undefined }) {
  const connect = useConnectTelegram();
  const disconnect = useDisconnectTelegram();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState('');
  return (
    <div className="rounded-[0.45rem] border border-line bg-panel-2/60 px-[0.9rem] py-[0.7rem]">
      <div className="flex items-center gap-[0.9rem]">
        <span className="flex h-[2.3rem] w-[2.3rem] shrink-0 items-center justify-center rounded-[0.4rem] bg-[#0d2a4f] text-brand-2">
          <Send className="h-[1.1rem] w-[1.1rem]" strokeWidth={1.8} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.88rem] text-ink">{t('Telegram')}</span>
          <span className="block text-[0.76rem] text-ink-2">{channel ? t('Sent by {v1} to chat {chatId}', { v1: channel.bot ?? 'your bot', chatId: channel.chatId }) : t('Notifications as Telegram messages, from a bot of your own — and AI Chat from your phone')}</span>
        </span>
        {channel ? (
          <button type="button" disabled={disconnect.isPending} onClick={() => disconnect.mutate()} className="h-[1.9rem] shrink-0 rounded-[0.35rem] border border-red/50 px-[0.7rem] text-[0.76rem] text-red hover:border-red disabled:opacity-60">
            {t('Disconnect')}
          </button>
        ) : (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="h-[1.9rem] shrink-0 rounded-[0.35rem] border border-line-strong px-[0.7rem] text-[0.76rem] text-ink hover:border-brand/60">
            {open ? t('Cancel') : t('Connect')}
          </button>
        )}
      </div>
      {!channel && open && (
        <form
          className="mt-[0.7rem] border-t border-line pt-[0.7rem]"
          onSubmit={(e) => {
            e.preventDefault();
            connect.mutate({ botToken: token.trim() }, { onSuccess: () => (setToken(''), setOpen(false)) });
          }}
        >
          <ol className="list-decimal space-y-[0.25rem] pl-[1.1rem] text-[0.76rem] leading-[1.1rem] text-ink-2">
            <li>
              {t('In Telegram, open')} <span className="text-ink">{t('@BotFather')}</span>{t(', send')} <span className="text-ink">{t('/newbot')}</span> {t('and follow it. It gives you a bot token.')}
            </li>
            <li>
              {t('Open your new bot and press')} <span className="text-ink">{t('Start')}</span> {t('(or send it any message), so it may write to you.')}
            </li>
            <li>{t('Paste the token here and press Connect. The bot sends you a hello.')}</li>
          </ol>
          <div className="mt-[0.6rem] flex gap-[0.5rem]">
            <input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              aria-label={t('Telegram bot token')}
              placeholder={t('123456789:AA…')}
              autoComplete="off"
              spellCheck={false}
              className="h-[2.1rem] min-w-0 flex-1 rounded-[0.35rem] border border-line-strong bg-[#050d18] px-[0.6rem] font-mono text-[0.76rem] text-ink placeholder:text-muted"
            />
            <button type="submit" disabled={!token.trim() || connect.isPending} className="h-[2.1rem] shrink-0 rounded-[0.35rem] bg-brand-deep px-[0.9rem] text-[0.78rem] font-medium text-white hover:bg-brand disabled:opacity-60">
              {connect.isPending ? t('Connecting…') : t('Connect')}
            </button>
          </div>
          {connect.error && <p className="mt-[0.5rem] text-[0.76rem] text-red">{connect.error.message}</p>}
        </form>
      )}
      {disconnect.error && <p className="mt-[0.5rem] text-[0.76rem] text-red">{disconnect.error.message}</p>}
    </div>
  );
}
